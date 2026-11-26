declare module 'qrcode' {
  const qrcode: { toDataURL(text: string, options?: { type?: 'image/png' | 'image/jpeg' | 'image/webp'; width?: number; margin?: number }): Promise<string> }
  export default qrcode
}
