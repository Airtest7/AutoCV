/** @type {import('next').NextConfig} */
export default {
  devIndicators: false,
  // Une pièce peut peser 10 Mo, plus l'enveloppe du formulaire.
  experimental: { serverActions: { bodySizeLimit: '11mb' } },
  poweredByHeader: false,
  serverExternalPackages: ['tesseract.js', '@napi-rs/canvas'],
  // Les actions reçoivent des données personnelles : on ne les écrit pas dans les journaux.
  logging: { serverFunctions: false },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'same-origin' },
    ] }]
  },
}
