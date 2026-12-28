/** El navegador que traen dentro Instagram, Facebook, TikTok y otras apps (no Safari ni Chrome). */
export function enNavegadorDeOtraApp(userAgent: string): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|BytedanceWebview|Snapchat|\bLine\/|; wv\)/i.test(userAgent);
}
