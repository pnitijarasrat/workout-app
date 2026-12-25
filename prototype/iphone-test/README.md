# iPhone behaviour test (throwaway, issue #11)

A test page plus a small push sender. Never merge this. It answers #11 only; it is not the app.

- `public/`: the page. The test steps are on the page itself, in the order to run them.
- `src/`: a Cloudflare Worker that sends the test notifications. It stores the phone's push address and the test titles, and accepts Apple push addresses only. It makes its own signing key, so there are no secrets to set up.

Needs a free Cloudflare account. Run from this folder:

    npx wrangler@4 login
    npx wrangler@4 deploy     # prints the address to open in Safari
    npx wrangler@4 tail       # optional: live log
    npx wrangler@4 delete     # when finished; also erases what it stored

Results: use "Share results" on the page, and paste the text into #11.
