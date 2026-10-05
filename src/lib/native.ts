import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/** True inside the Android (Capacitor) shell, false in the browser/PWA. */
export const isNative = Capacitor.isNativePlatform()

/**
 * Hand a text file to the user. Browser: anchor download. Android WebView
 * ignores `download`, so write to the cache and open the share sheet
 * (Drive, Files, WhatsApp…). Resolves false if the user cancels the share.
 */
export async function saveTextFile(name: string, text: string, mime: string): Promise<boolean> {
  if (!isNative) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
    return true
  }
  try {
    const { uri } = await Filesystem.writeFile({
      path: name,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    })
    await Share.share({ title: name, files: [uri] })
    return true
  } catch {
    return false
  }
}
