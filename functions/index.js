// functions/index.js
const { onDocumentWritten, onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { DateTime } = require("luxon");

initializeApp();

const APP_URL = process.env.NOTE_APP_URL || "https://notes-app-nurlan.com"; // used in share emails

/*******************************
 * NOTES: share email on changes
 *******************************/
exports.emailOnShare = onDocumentWritten("notes/{noteId}", async (event) => {
  const before = event.data?.before?.data() || { sharedWith: [] };
  const after = event.data?.after?.data() || null;
  if (!after) return; // note deleted

  const beforeSet = new Set(Array.isArray(before.sharedWith) ? before.sharedWith : []);
  const afterSet = new Set(Array.isArray(after.sharedWith) ? after.sharedWith : []);
  const added = [...afterSet].filter(x => !beforeSet.has(x));
  if (added.length === 0) return;

  const auth = getAuth();
  let ownerName = "Someone";
  try {
    if (after.ownerId) {
      const owner = await auth.getUser(after.ownerId);
      ownerName = owner.displayName || (owner.email ? owner.email.split("@")[0] : "Someone");
    }
  } catch (_) { }

  const noteTitle = after.title || "a note";
  const noteId = event.params.noteId;
  const noteLink = `${APP_URL}/notes/${encodeURIComponent(noteId)}`;

  const isEmail = (s) => typeof s === "string" && s.includes("@");
  const toEmails = (
    await Promise.all(added.map(async idOrEmail => {
      if (isEmail(idOrEmail)) return idOrEmail;
      try {
        const u = await auth.getUser(idOrEmail);
        return u.email || null;
      } catch { return null; }
    }))
  ).filter(Boolean);

  if (toEmails.length === 0) return;

  const html = `
  <div style="background:#f6f7fb;padding:24px;">
    <table role="presentation" cellspacing="0" cellpadding="0" width="100%" style="max-width:640px;margin:auto;background:#ffffff;border:1px solid #e8e8ef;border-radius:12px;font-family:Inter,Segoe UI,Arial,sans-serif;">
      <tr>
        <td style="padding:24px 24px 16px;">
          <div style="font-size:18px;font-weight:700;color:#111827;line-height:1.3;">
            ${escapeHtml(ownerName)} shared a note with you
          </div>
          <div style="margin-top:6px;font-size:14px;color:#6b7280;">You’ve been granted access to the note below.</div>
        </td>
      </tr>
      <tr>
        <td style="padding:0 24px 16px;">
          <div style="padding:14px 16px;border:1px solid #e5e7eb;border-radius:10px;background:#fafafa;">
            <div style="font-size:14px;color:#374151;">Title</div>
            <div style="margin-top:4px;font-size:16px;font-weight:600;color:#111827;">
              ${escapeHtml(noteTitle)}
            </div>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:0 24px 24px;">
          <a href="${noteLink}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:600;">View note</a>
          <div style="margin-top:10px;font-size:12px;color:#9ca3af;">
            If the button doesn’t work, copy & paste this link:<br/>
            <span style="word-break:break-all;color:#6b7280;">${noteLink}</span>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 24px 24px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;">
          Sent by Notes App • Please don’t reply to this message.
        </td>
      </tr>
    </table>
  </div>`.trim();

  const text = `${ownerName} shared "${noteTitle}" with you.\nOpen: ${noteLink}`;
  const db = getFirestore();

  await Promise.all(
    toEmails.map((to) =>
      db.collection("mail").add({
        to: [to],
        message: { subject: `${ownerName} shared ${noteTitle} with you`, text, html }
      })
    )
  );
});

/*********************************
 * REMINDERS: scheduler + helpers
 *********************************/

// Compute nextSendAt from fields (user local tz -> UTC)
function nextFromFields({ date, time, timezone }) {
  if (!date || !time) return null;
  const dt = DateTime.fromFormat(`${date} ${time}`, "yyyy-MM-dd HH:mm", { zone: timezone || "UTC" });
  return dt.isValid ? dt.toUTC() : null;
}

// Add months/weeks/days based on repeat
function advance(dtLocal, repeat) {
  if (repeat === "daily") return dtLocal.plus({ days: 1 });
  if (repeat === "weekly") return dtLocal.plus({ weeks: 1 });
  if (repeat === "monthly") return dtLocal.plus({ months: 1 });
  return null; // none
}

// On create: if client didn’t set nextSendAt, compute it
exports.onReminderCreate = onDocumentCreated("reminders/{id}", async (event) => {
  const data = event.data?.data();
  if (!data) return;

  if (!data.nextSendAt && data.date && data.time) {
    const next = nextFromFields({ date: data.date, time: data.time, timezone: data.timezone });
    if (next) {
      await event.data.ref.update({ nextSendAt: Timestamp.fromDate(next.toJSDate()) });
    }
  }
});

// Every minute: find due reminders, send email via /mail, then advance nextSendAt
exports.reminderDispatcher = onSchedule("every minute", async () => {
  const db = getFirestore();
  const now = Timestamp.now();

  const querySnap = await db.collection("reminders")
    .where("isArchived", "==", false)
    .where("nextSendAt", "<=", now)
    .limit(50)
    .get();


  console.log(`[reminderDispatcher] due count: ${querySnap.size} at ${now.toDate().toISOString()}`);

  if (querySnap.empty) return;


  const batch = db.batch();

  for (const doc of querySnap.docs) {
    const r = doc.data();

    // Compose email (Trigger Email extension will send it)
    const to = r.emailTo || r.ownerEmail || null;
    if (to) {
      const subject = `Reminder: ${r.title || "Untitled"}`;
      const text = [
        r.description || "",
        "",
        `When: ${r.date || ""} ${r.time || ""} (${r.timezone || "UTC"})`
      ].join("\n");

      const mailRef = db.collection("mail").doc();
      batch.set(mailRef, {
        to: Array.isArray(to) ? to : [to],
        message: { subject, text }
      });
      console.log(`[reminderDispatcher] queued email for ${to} (reminder ${doc.id})`);
    } else {
      console.warn(`[reminderDispatcher] no recipient for reminder ${doc.id} — skipping`);
    }

    // Advance schedule
    const tz = r.timezone || "UTC";
    const localCur = DateTime.fromFormat(`${r.date || ""} ${r.time || ""}`, "yyyy-MM-dd HH:mm", { zone: tz });
    const nextLocal = advance(localCur, r.repeat || "none");

    const updates = { lastSentAt: now, updatedAt: FieldValue.serverTimestamp() };

    if (nextLocal) {
      updates.nextSendAt = Timestamp.fromDate(nextLocal.toUTC().toJSDate());
      // keep date/time in doc aligned with next occurrence (optional)
      updates.date = nextLocal.toFormat("yyyy-MM-dd");
      updates.time = nextLocal.toFormat("HH:mm");
      updates.status = "scheduled";
    } else {
      // one-time: mark sent and remove nextSendAt
      updates.nextSendAt = FieldValue.delete();
      updates.status = "sent";
    }

    batch.update(doc.ref, updates);
  }

  await batch.commit();
  console.log("[reminderDispatcher] batch committed");
});

// Simple HTML escape to avoid breaking markup in emailOnShare
function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
