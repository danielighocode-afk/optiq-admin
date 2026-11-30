# OPTIQ Admin Dashboard

A static website (no build step) for managing the OPTIQ app: students, quizzes, scores, activity charts and admins.

## Setup (about 10 minutes)

1. **Database.** In Supabase open SQL Editor, paste the whole of `sql/20261124120000_admin.sql` and press Run. It is safe to run twice. It makes you (danielighocode@gmail.com) the owner.
2. **Connect the site.** Open `js/config.js` and replace `PASTE-YOUR-ANON-OR-PUBLISHABLE-KEY-HERE` with your anon/publishable key (Supabase → Project Settings → API). Never put the service_role key anywhere in this site.
3. **Host it.** Upload this whole folder to any static host (Netlify, Cloudflare Pages, GitHub Pages, Vercel). Open index.html at the site's address.
4. **Google sign-in for the dashboard.** Add the dashboard's address to Supabase → Authentication → URL Configuration → Redirect URLs. (Email and password sign-in works without this.)
5. **Add the Course Rep and Assistant Course Rep.** Each signs in to the OPTIQ app once, then in the dashboard go to Admins → add their email as "rep". Reps can view students and scores and add/edit quizzes; only you can manage admins.

## Update the app so dashboard quizzes show up

Copy the files from `app-changes/` into your OPTIQ project (same paths), push to GitHub and let the APK build again. Students get new quizzes when they open the app or return to it; the last list is cached for offline use.

## Not in version 1

Managing courses from the dashboard, deleting or blocking students.

## App updates for students

1. Run `sql/20261127100000_app_release.sql` in Supabase (once).
2. Open **App updates** in the dashboard, enter the newest version, your download page link and what is new, then Save.
3. Students with an older version see "Update available" when they open the app. The button opens your download page.
4. To release a new version later: raise "version" in package.json, push to GitHub, put the new APK on your download site, then set the same version in the dashboard.

The first APK with this feature (version 1.0.0) must be installed by hand once. After that, every update is announced inside the app.

## Import notes from a PDF (free)
Open a course, press **Import from PDF**, and choose a text PDF (up to 25 MB).
The file is read in your browser and nothing is uploaded until you press **Save**.
Each "Chapter N:" becomes one topic (one page in the app). On the review screen you can
untick chapters, rename them, press **Preview** to see how they will look, or **Edit text**
to fix anything. Chapters with tables show a warning, so check the columns in Preview.
An "Introduction" is unticked by default. Choose **Add after existing topics** or **Replace**
(Replace inserts the new topics first, then removes the old ones). Scanned (image-only) PDFs
are not supported.
Deploy the whole site, including the `vendor/` folder (about 1.8 MB), then hard-refresh (Ctrl+Shift+R).

### Pictures and diagrams in notes
Diagrams in the PDF are cut out and shown inside the topic, with their "Figure" caption underneath.
You will see a "1 picture" tag on each chapter, and Preview shows them. Pictures are stored when you press **Save**.

One-time setup: open Supabase > SQL Editor, paste `sql/20261128100000_topic_images.sql` and press Run.
Until you do, Save stops with a message saying the picture storage is not set up, and nothing is half-saved.

Pictures come only from PDF import (there is no add-picture button in the topic editor). A picture in a note is the line
`![caption](https://...)`; deleting that line removes it.

### Lists
A list written inside a paragraph as "(1) ... (2) ... (3) ..." becomes a proper list, one item per line, with numbers
and bullets lined up. This happens when importing and also when showing notes, so topics saved earlier look better too.
Three or more numbers starting at (1) are needed, so a stray "(2)" in a sentence is left alone.

### Make quiz from notes
On a course page, press **Make quiz from notes** (or **Quiz** beside one topic). A window asks:
- how many questions (1 to 50),
- how many answers each question has (2 to 6),
- which topics to use, and which kinds of question (which term is described, what a term means,
  fill in the blank, lists, tables).

The questions are made from the notes by simple rules, with no AI and no cost. They open in the quiz editor as a **draft**
for you to read, correct and delete before you tick "Visible to students". Your last choices are remembered.
Notes with **bold terms**, lists and tables give the most questions. Owner and Course reps can both use it.
