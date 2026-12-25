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
  const file = files.find((candidate) => navigator.canShare?.({ files: [candidate] }))
  if (!file) throw new Error('This phone can share neither .json nor .txt files')
  try {
    await navigator.share({ files: [file] })
    return true
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return false
    throw error
  }
}
