# Folder tim

Folders listed here show up for every editor under **Folder → Folder tim (dari admin)**.
Editors can use them and copy them, but can't change them.

## Publish a folder an editor sent you

1. The editor clicks **📨 Kirim ke admin** in the app and sends you the file, for example `klien-a.json`.
2. Put that file in this `folders/` folder (keep the name lowercase, letters, numbers and `-` only).
3. Add the file name to `index.json`:

   ```json
   {
     "folders": ["klien-a.json", "klien-b.json"]
   }
   ```

4. Commit and push to `main`. After GitHub Pages updates (a minute or two), editors see it after reloading the app.
   Editors who run the app offline from the ZIP need to download the new ZIP.

To update a folder, replace its file with the new one the editor sends. To remove it, delete the file
and its name in `index.json`.

The app checks every file before showing it (same rules as an imported folder, see `js/folders.js`).
A file that fails the check is skipped, with the reason in the browser console (F12 → Console).
