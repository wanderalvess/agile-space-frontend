import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';
import { Toaster } from 'sonner'
import { Calmaria } from '@/components/workspace/Calmaria';
import { NovoChamadoHost } from '@/components/support/NovoChamadoHost';
import { PushHost } from '@/components/push/PushHost';
import { UserProvider } from '@/context/UserContext';
import { AuthProvider } from '@/context/AuthContext';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { IdentityGatekeeper } from '@/components/auth/IdentityGatekeeper';
import { BackendHealthGatekeeper } from '@/components/layout/BackendHealthGatekeeper';
import { MonacoConfig } from '../components/layout/MonacoConfig';
import { SystemConfigProvider } from '@/context/SystemConfigContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { Outfit, Inter, JetBrains_Mono } from 'next/font/google';


const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
  preload: false,
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
  preload: false,
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Permite ampliar com os dedos: travar em 1 impedia quem precisa de letra maior.
  maximumScale: 5,
  // Cor da barra do navegador no celular: o fundo do tema padrão, claro e escuro.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#020617' },
  ],
};

export const metadata: Metadata = {
  title: 'Portal Tech V&D | Hub de Varejo e Distribuição',
  description: 'A plataforma definitiva para cerimônias ágeis, estimativas de poker, planejamento de sprint, reviews (showcase) e retrospectivas. Design Premium para times ambiciosos.',
  keywords: ['ágil', 'scrum', 'poker', 'sprint review', 'retrospectiva', 'espaço ágil', 'gestão de squads'],
  authors: [{ name: 'Portal Tech V&D' }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`h-full ${outfit.variable} ${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Portal Tech V&D" />
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var savedTheme = localStorage.getItem('theme');
                  var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                  var isDark = savedTheme === 'dark' || (savedTheme !== 'light' && prefersDark);
                  var variant = localStorage.getItem('theme-variant') || 'default';
                  var root = document.documentElement;
                  if (isDark) {
                    root.classList.add('dark');
                  } else {
                    root.classList.remove('dark');
                  }
                  var themes = ['default', 'nebula', 'cyberpunk', 'midnight', 'nordic', 'azul', 'leitura'];
                  // Nome que não existe mais é o do tema azul, renomeado: quem o escolheu continua com ele.
                  if (themes.indexOf(variant) < 0) { variant = 'azul'; localStorage.setItem('theme-variant', variant); }
                  themes.forEach(function(v) {
                    root.classList.remove('theme-' + v);
                  });
                  root.classList.add('theme-' + variant);
                  if (variant !== 'default') {
                    root.style.removeProperty('--primary');
                    root.style.removeProperty('--ring');
                  }
                } catch (e) {}
              })();
            `
          }}
        />
      </head>
      <body className="font-body antialiased bg-background text-foreground transition-colors duration-150" suppressHydrationWarning>
        <ThemeProvider>
          <SystemConfigProvider>
            <AuthProvider>
              <PushHost />
              <AuthGuard>
                <UserProvider>
                  <BackendHealthGatekeeper>
                    <IdentityGatekeeper>
                      <div className="relative flex min-h-dvh flex-col overflow-x-clip">
                        <main className="flex flex-col flex-1 w-full overflow-x-clip">{children}</main>
                        <Calmaria />
                        <NovoChamadoHost />
                      </div>
                    </IdentityGatekeeper>
                  </BackendHealthGatekeeper>
                </UserProvider>
              </AuthGuard>
            </AuthProvider>
          </SystemConfigProvider>
          <MonacoConfig />
        </ThemeProvider>

        <Toaster position="bottom-right" mobileOffset={{ bottom: 'calc(var(--barra-inferior) + 16px)' }} richColors closeButton theme="system" />
      </body>
    </html>
  );
}
