import {convexAuthProvider} from '@convex-dev/auth/server';
import {authKitProviders} from './workos.js';
export default {providers:[convexAuthProvider(),...authKitProviders(process.env.PATCHPICK_AUTHKIT_CLIENT)]};
