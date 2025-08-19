'use client';
import { useRouter } from 'next/navigation';
import NoteForm from '@/components/dashboard/NoteForm';

export default function NewNotePage() {
    const router = useRouter();
    return (
        <NoteForm
            mode="create"
            onSaved={() => router.push('/dashboard')}
        />
    );
}