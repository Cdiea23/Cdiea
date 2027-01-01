CDIEA PORTFOLIO + ADMIN UPDATE

FILES IN THIS PACKAGE
- index.html              Replace the website's root index.html
- admin/index.html        Replace admin/index.html
- admin/admin.js          Replace admin/admin.js
- admin/style.css         Replace admin/style.css
- SUPABASE_SETUP.sql      Database columns + MP4 bucket + admin-only video storage policies

IMPORTANT BEFORE UPLOADING
1. Keep a backup/download of the current GitHub repository first.
2. In Supabase, open SQL Editor, create a New query, paste all of SUPABASE_SETUP.sql and run it once.
3. Check that the existing portfolio-images bucket is PUBLIC, because the public portfolio page loads its images using public URLs. Do not delete it or rename it.
4. The SQL creates portfolio-videos as a PUBLIC bucket for playback, but only signed-in accounts listed in public.admin_users can upload/update/delete there.
5. Do not place a Supabase service_role key in any of these files. The supplied anon/publishable key is the browser-safe key.

GITHUB FILE PLACEMENT
At the repository root, the structure should look like this:
  index.html
  admin/
    index.html
    admin.js
    style.css

Replace the existing files at those exact locations. Do not upload the folder as an extra nested directory. Commit the changes, then wait for Render to deploy.

ADMIN USE
1. Open https://YOUR-DOMAIN/admin/ and sign in with the existing Supabase admin account.
2. Choose a category, enter title/caption, choose files and upload.
3. Book Cover Designs: select 1 to 4 images together. The first selected image is the cover; the other selected images are included in the same project's lightbox gallery.
4. Edited Videos: choose an MP4. Maximum size in this dashboard is 500 MB.
5. Hide/Show, Change order, Edit text and Delete are available in the item list. Deleting a book gallery removes all its image rows and stored images.

NOTES
- Existing sample artwork cards have been removed from the portfolio grids. The grids are populated from visible Supabase portfolio_items.
- The original blue default theme, theme switcher, sticky header, hero, contact form, and existing visual design are retained.
- Image display uses natural aspect ratio (width 100%, height auto), avoiding forced crop/stretch.
- This code expects the existing public.portfolio_items and public.admin_users tables and existing image-bucket upload policies to remain in place.
- If the database has a category CHECK constraint that rejects the new value 'graphic-design' or 'edited-video', the upload will show a database error. In that case, inspect the constraint before changing it; do not drop unknown constraints blindly.
