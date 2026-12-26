import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.joelleupp.climbinglogbook',
  appName: 'Climbing Logbook',
  webDir: 'dist',
  // Map tile servers want to know which app is asking.
  appendUserAgent: 'ClimbingLogbook/2.0 (+https://github.com/JoelLeupp/climbing-logbook)',
  // The local database belongs to this origin: changing the scheme would hide everyone's data.
  // With http the app may also reach a server in the home network that has no certificate.
  server: { androidScheme: 'http' },
  plugins: { SystemBars: { insetsHandling: 'css', style: 'LIGHT' } },
}

export default config
