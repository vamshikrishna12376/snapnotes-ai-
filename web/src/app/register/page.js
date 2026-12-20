import { Suspense } from 'react';
import Navbar from '@/components/Navbar';
import AuthForm from '@/components/AuthForm';

export const metadata = {
  title: 'Sign up · SnapNotes AI',
};

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar user={null} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-12">
        <Suspense fallback={<div className="text-sm text-slate-500">Loading form...</div>}>
          <AuthForm mode="register" />
        </Suspense>
      </main>
    </div>
  );
}
