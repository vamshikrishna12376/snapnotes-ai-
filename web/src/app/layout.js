import './globals.css';

export const metadata = {
  title: 'SnapNotes AI',
  description: 'Capture notes, attach images and PDFs, and summarize instantly with AI.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
