// This entry is bundled into the shared browser script at build time.
import {inject} from '@vercel/analytics';
import {enabled, pageOnly} from '../usage.mjs';

if (enabled(location.hostname, navigator)) {
  inject({mode:'production', beforeSend:pageOnly}, __OBSERVABILITY_CONFIG__);
}
