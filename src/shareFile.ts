/**
 * Offers a JSON file on the phone's share sheet, as .txt if it won't take .json.
 * Resolves to whether it was shared, which is false if the user closed the sheet.
 * Has to be called right at a tap, before anything is awaited.
 */
export async function shareJson({ name, text }: { name: string; text: string }): Promise<boolean> {
  const files = [
    new File([text], `${name}.json`, { type: 'application/json' }),
    new File([text], `${name}.txt`, { type: 'text/plain' }),
  ]
  let failure: unknown = new Error('This phone can share neither .json nor .txt files')
  for (const file of files) {
    if (!navigator.canShare?.({ files: [file] })) continue
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false
      // The type can still be refused here, so try the next one.
      failure = error
    }
  }
  throw failure
}
