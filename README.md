# DevConnect

A small publishing app for developers to share engineering notes. Create a post, find it in the community feed, and use the post page to see the author and related writing.

**Stack:** Node.js · Express · EJS · MongoDB · Mongoose

![DevConnect dashboard showing a sample engineering note, captured locally with fictional data](docs/dashboard-preview.webp)

## Try a 60-second walkthrough

1. Open the app and create a **local test account**. Use a fictional address such as `demo@example.test`.
2. Sign in and publish a short note. Example: **When to paginate a feed**: “Return the newest 20 posts first. Load the rest as the reader scrolls.”
3. Open **Explore** to find the note in the community feed. Open its detail page to see the author and the full text.

The screenshot uses fictional data loaded into the local app for the preview. No public deployment is needed for the walkthrough.

## Run locally

You’ll need **Node.js 22 or newer** and a local MongoDB instance.

```sh
git clone https://github.com/singhanurag0317-bit/DevConnect.git
cd DevConnect
npm ci
```

Copy [`.env.example`](.env.example) to `.env`. Update `MONGO_URI` if your local database uses a different address, then set `JWT_SECRET` to your own long random value. Keep `.env` out of Git.

```sh
npm start
```

Open [localhost:5000](http://localhost:5000). The app connects to MongoDB before accepting requests.

## How a post gets from form to feed

| Step | Where to look |
| --- | --- |
| Show the write form and handle its submission | [EJS form](views/pages/createPost.ejs) and [Express view routes](routes/viewRoutes.js) |
| Store the post with its author and timestamps | [Mongoose post model](models/Post.js) |
| Query posts newest-first and render the community feed | [Express view routes](routes/viewRoutes.js) and [Explore template](views/pages/explore.ejs) |

The [API routes](routes/postRoutes.js) expose separate JSON endpoints for posts. This is a learning project; use synthetic data for local evaluation, not real accounts or production data.
