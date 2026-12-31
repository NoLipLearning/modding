/// <reference path="./the-page.d.ts" />
/** Builds the page: everything in index.html, dressed by styles.css. Import it before app.ts, which looks for its parts. */
import { use, type Rule } from './css';
import { body, make, type Page } from './dom';
import { html, sheets } from 'the-page';

use(...(sheets as Rule[][]));
for (const n of html as Page[]) body.append(make(n));
