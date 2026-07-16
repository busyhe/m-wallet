export const siteConfig = {
  name: 'M-Wallet',
  url: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
  links: {
    github: 'https://github.com/busyhe/m-wallet'
  }
}

export type SiteConfig = typeof siteConfig
