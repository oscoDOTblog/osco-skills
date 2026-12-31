// The game loads, enters XR and logs no errors. Copy to scripts/smoke-boot.mjs.
import { enter, noErrors, picture } from './xr.mjs';

enter();
console.log('picture ' + picture());
noErrors();
