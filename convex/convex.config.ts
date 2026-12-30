import {defineApp} from 'convex/server';
import auth from '@convex-dev/auth/convex.config.js';
import password from '@convex-dev/auth/components/password/convex.config.js';
import username from '@convex-dev/auth/components/username/convex.config.js';

import github from '@convex-dev/auth/components/github/convex.config.js';
import {v} from 'convex/values';
const app=defineApp({env:{
  AUTH_GITHUB_CLIENT_ID:v.string(),
  AUTH_GITHUB_CLIENT_SECRET:v.string()
}});
app.use(github,{httpPrefix:'/oauth/github',env:{
  CLIENT_ID:app.env.AUTH_GITHUB_CLIENT_ID,CLIENT_SECRET:app.env.AUTH_GITHUB_CLIENT_SECRET
}});
app.use(auth);
app.use(password);
app.use(username);
export default app;
