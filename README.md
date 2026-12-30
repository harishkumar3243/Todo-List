# daymark

A calm, local-first task planner built with React and Vite. Tasks, lists, and preferences are stored in the browser with IndexedDB; they are not synchronized to a cloud account.

## Run locally

The app's `package.json` is inside `TodoList`, so run npm from that directory:

```bash
cd TodoList
npm install
npm run dev
```

Vite prints the local URL (usually <http://localhost:5173>).

## Production build

```bash
cd TodoList
npm run build
npm run preview
```

The production app registers a service worker to cache the application shell and static assets for offline use. Use the same browser and device to access local task data. Use Settings to export a JSON backup before changing devices or clearing browser data.

## License

This project is licensed under the [MIT License](LICENSE).
