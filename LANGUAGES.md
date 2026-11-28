# Website languages

The website provides English (default) and Bengali from a button in each page header. The selection is stored locally under `cc-language` and retained across navigation, reloads and other tabs on the same origin. If browser storage is unavailable the current page still switches.

- `dist/i18n-bn.js` contains the local Bengali catalogue as English/Bengali text pairs. Add longer complete phrases before relying on phrase substitutions for new content.
- `dist/i18n.js` applies translations to page text, labels, placeholders, image descriptions and newly rendered popup/filter content. It retains each original English string, so switching back restores it. Form values, data attributes, URLs, product identifiers and user-entered content are not translated or overwritten.
- `dist/i18n.css` provides Bengali typography and responsive header space for the switch.
- All static HTML entrypoints include the language scripts after the application scripts.

The implementation has no translation service dependency and does not send page content or form values to an external translation API. Product names, people names, technology names, logos and text embedded inside image artwork remain unchanged.

Validation: all eight main routes at desktop and mobile sizes; saved language across navigation; category filtering and dynamic details; English restoration; syntax checks for both scripts.
