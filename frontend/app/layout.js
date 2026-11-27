import { Bricolage_Grotesque, Kantumruy_Pro } from 'next/font/google';
import AuthProvider from '@/components/AuthProvider';
import ApiKeepAlive from '@/components/ApiKeepAlive';
import SchoolProvider from '@/components/SchoolProvider';
import Shell from '@/components/Shell';
import './globals.css';

const body = Kantumruy_Pro({ subsets:['latin','khmer'], variable:'--f-body', display:'swap' });
const display = Bricolage_Grotesque({ subsets:['latin'], axes:['opsz'], variable:'--f-display', display:'swap' });

export const metadata = {
  title: 'Sala School Management',
  description: 'Students, attendance, grades, fees and more for Sala Secondary School.'
};

export default function RootLayout({ children }){
  // The API host is baked in at build time (NEXT_PUBLIC_API_URL). Preconnecting
  // saves the DNS + TLS handshake on the first data request.
  const apiHost = process.env.NEXT_PUBLIC_API_URL;

  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <head>
        {apiHost ? <>
          <link rel="preconnect" href={apiHost}/>
          <link rel="dns-prefetch" href={apiHost}/>
        </> : null}
      </head>
      <body>
        {/* The school data loads only after sign-in (AuthProvider gates it). */}
        <AuthProvider>
          {/* Keeps the free Render instance warm while a tab is open. */}
          <ApiKeepAlive/>
          <SchoolProvider>
            <Shell>{children}</Shell>
          </SchoolProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
