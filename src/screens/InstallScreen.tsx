/** All there is in Safari, where the app neither reads nor saves anything. */
export function InstallScreen() {
  return (
    <div className="app">
      <main>
        <header>
          <h1>Add Workout to your Home Screen</h1>
          <p className="note">It works from there, with your data kept on this phone.</p>
        </header>
        <ol className="steps">
          <li>In Safari, tap Share. If you don't see it, tap ••• first.</li>
          <li>Scroll down and tap “Add to Home Screen”.</li>
          <li>If you see “Open as Web App”, keep it on. Then tap Add.</li>
          <li>Open Workout from your Home Screen.</li>
        </ol>
      </main>
    </div>
  )
}
