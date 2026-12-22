import * as rolodex from './rolodex.mjs';
import * as tablink from './tablink.mjs';

Hooks.once('init', () => {
  rolodex.registerSettings();
  tablink.registerSettings();
});

Hooks.once('ready', () => {
  rolodex.setup();
  tablink.setup();
});
