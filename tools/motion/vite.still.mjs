/** The dev server for pictures: it never reloads the page, so code can change while a run goes on. */
import base from '../../packages/client/vite.config.ts';

export default { ...base, root: 'packages/client', server: { hmr: false, watch: null } };
