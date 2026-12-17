# Changelog

All notable changes to this project will be documented in this file.

## [1.3.0](https://github.com/jeroenzwart/istanbun/releases/tag/v1.3.0) (2026-12-17)

### Features

- **coverage:** hint when a threshold can be raised ([812d76a](https://github.com/jeroenzwart/istanbun/commit/812d76ae885c4f24c6cd620975a7d4993a23fd3d))
- **coverage:** resolve lcov paths against the package that wrote them ([e7fce57](https://github.com/jeroenzwart/istanbun/commit/e7fce57ed3f02dda0e51b8f9dd78c7fcdf54f0ac))
- **coverage:** honour c8 and istanbul ignore comments ([7da9544](https://github.com/jeroenzwart/istanbun/commit/7da954459e951b7af09cee6a2ffe1fc6ceaeeee6))
- **coverage:** add --include to limit the report ([1437cad](https://github.com/jeroenzwart/istanbun/commit/1437cad394773b61c4302af73552108894495b4c))
- **report:** compare the markdown total with a base summary ([101dc4b](https://github.com/jeroenzwart/istanbun/commit/101dc4b30b54fb5d90b83cd1431e13e69dcd8e92))
- **cli:** accept Istanbul json files in --lcov ([627e822](https://github.com/jeroenzwart/istanbun/commit/627e822d3293c308c77f4219946ee61d7e5f4fa8))
- **coverage:** add --changed-since for patch coverage ([d73552d](https://github.com/jeroenzwart/istanbun/commit/d73552d949f24deca0bcc32590540ed5417804d7))
- **coverage:** add thresholds with a clear failure message ([80eb9a4](https://github.com/jeroenzwart/istanbun/commit/80eb9a41d43f44fd71b25e12a0d4d6d59b81ffe2))

### Bug Fixes

- **coverage:** show 0% for a report without files ([7c38999](https://github.com/jeroenzwart/istanbun/commit/7c38999f9bd1ea153252c6abfe14445bdc125aa7))
- **coverage:** drop changed lines of a diff header that is not read ([d95b77a](https://github.com/jeroenzwart/istanbun/commit/d95b77a9a0c0f13b6cdb98292cb826d04d609f54))
- **config:** reject thresholds that are not a percentage ([f5339d4](https://github.com/jeroenzwart/istanbun/commit/f5339d4cf690e58936fe334cf0d46a349601bb3f))
- **coverage:** do not add files from a json input as unloaded ([1a42999](https://github.com/jeroenzwart/istanbun/commit/1a42999fbc769c2ff7faa6f93d49d6b7c1d22289))

### Code Refactoring

- **coverage:** move building the coverage map to a collector ([81b3edd](https://github.com/jeroenzwart/istanbun/commit/81b3edd523e32fa8b9d06cf63f3c843ebc2ffd5b))

### Documentation

- **readme:** add a features overview and correct the new sections ([31ec1bb](https://github.com/jeroenzwart/istanbun/commit/31ec1bb5a2ed5afce240b1bcffd998ba3c9a000f))
- add feature research report ([ef79667](https://github.com/jeroenzwart/istanbun/commit/ef796672295d3b74fb5435bf71a203a8c8873b95))
- **readme:** add recipes for GitHub code coverage, comments and a badge ([9b67335](https://github.com/jeroenzwart/istanbun/commit/9b67335d79d2d796ea6fde48c46948a040978e4d))

### Tests

- **coverage:** do not sign the commits of the patch coverage spec ([62587fd](https://github.com/jeroenzwart/istanbun/commit/62587fd97ad84aa77965e17791fd4556b5378d17))

### Chores

- **release:** create the GitHub release with shipmark ([af7c924](https://github.com/jeroenzwart/istanbun/commit/af7c9249bf6a866baa9b5d9463c1b698c4603fcf))
## [1.2.0](https://github.com/jeroenzwart/istanbun/releases/tag/v1.2.0) (2026-12-16)

### Features

- **coverage:** add --all for files no test loaded ([7df2b45](https://github.com/jeroenzwart/istanbun/commit/7df2b4532a4ef14f6f7faf2b9ec950079a04339c))
- **cli:** add --open to show the html report ([a4b2b73](https://github.com/jeroenzwart/istanbun/commit/a4b2b732f6b5088f7085a772dbe1c688646ec441))
- **report:** add a markdown reporter ([ecd3106](https://github.com/jeroenzwart/istanbun/commit/ecd3106bb2057662a946180d1db444bfeb3ed541))
- **report:** make the watermarks configurable ([f3fddc9](https://github.com/jeroenzwart/istanbun/commit/f3fddc955113d0d2c9c619657d0e93641d9cfecf))
- **coverage:** count functions from Bun's function totals ([ce84422](https://github.com/jeroenzwart/istanbun/commit/ce8442274e9279e573c68eb9384d4c805c0a47f0))

### Documentation

- **readme:** add a report screenshot and CI recipes ([82118ad](https://github.com/jeroenzwart/istanbun/commit/82118add3362a8652594b45b0bcee0f1dc6c9497))

### Tests

- **cli:** make the failing .env check independent of the platform ([aa07d73](https://github.com/jeroenzwart/istanbun/commit/aa07d73360188ef0825d94508df6890a4847c348))

### Build System

- **package:** add keywords, homepage and bugs for the npm page ([537eef7](https://github.com/jeroenzwart/istanbun/commit/537eef781716eeb93ff4bbc4d14768ea2ba4b832))

### Continuous Integration

- **checks:** test Linux in Docker locally instead of macOS in CI ([5c5ed58](https://github.com/jeroenzwart/istanbun/commit/5c5ed58809ee8f88c2d6729d394c74a03d20a114))
## [1.1.0](https://github.com/jeroenzwart/istanbun/releases/tag/v1.1.0) (2026-12-16)

### Features

- add reporter options, custom reporters and lcov merging ([031ad1a](https://github.com/jeroenzwart/istanbun/commit/031ad1afa0148c78e664503a0dddd003b6f29ea9))

### Bug Fixes

- **lcov:** reject fields that are not whole numbers ([a3518b0](https://github.com/jeroenzwart/istanbun/commit/a3518b0d32076eb46a70c4985562226569bfa2e5))
- **lcov:** give functions with the same name their own hits ([3e2ed68](https://github.com/jeroenzwart/istanbun/commit/3e2ed68ea989412007ff0de87c6fe664baeede4d))
- **report:** reject reporter modules without an execute method ([b2a7f37](https://github.com/jeroenzwart/istanbun/commit/b2a7f37fec51deb3d089276010e47d5ab53f05e9))
- **cli:** reject --coverage-dir in the bun test arguments ([5cc1aa5](https://github.com/jeroenzwart/istanbun/commit/5cc1aa5659f26310289684d987d9725e4542b55a))
- **runner:** start bun test with the running Bun ([26a889a](https://github.com/jeroenzwart/istanbun/commit/26a889ac0be587e254af7ffbadb06c4ddabe8eb3))
- **runner:** forward SIGTERM and SIGHUP to bun test ([7575cc4](https://github.com/jeroenzwart/istanbun/commit/7575cc4065dc505c9209b46ae175e7629229e548))
- **watch:** report again when a rerun leaves the coverage unchanged ([8fe50a0](https://github.com/jeroenzwart/istanbun/commit/8fe50a0c444d0041c54149d8dc19b6ce66bdce3e))
- **cli:** warn when the .env cleanup cannot check the environment ([d54d8f5](https://github.com/jeroenzwart/istanbun/commit/d54d8f5bc644307ab9658defb3adb88fbc99d131))
- **runner:** serialise overlapping report cycles in watch mode ([27a4a4f](https://github.com/jeroenzwart/istanbun/commit/27a4a4fba3216872a678eb17452689cbd7b3a5e8))

### Tests

- move waitUntil to a shared helper ([416a362](https://github.com/jeroenzwart/istanbun/commit/416a362703cb7f58a40348621fceabc4f7bc5be8))
- **runner:** keep intended failures out of the CI annotations ([9d97200](https://github.com/jeroenzwart/istanbun/commit/9d972000f5ff67e2b153f89d806ed0c7bf8fbd0c))
- **runner:** wait on conditions in the LcovWatcher spec ([51ab356](https://github.com/jeroenzwart/istanbun/commit/51ab356cbc14f7346ca9daef09f29d54ae7874de))

### Build System

- **deps:** update the development dependencies ([5e3ebb0](https://github.com/jeroenzwart/istanbun/commit/5e3ebb01d7475489d189628510a98dd6c2655cfd))
- **knip:** treat the CLI bin as an entry point ([8ef3617](https://github.com/jeroenzwart/istanbun/commit/8ef3617bcd8ee82622371f942bfbdae3a9a73d08))

### Continuous Integration

- pin Bun and the action digests ([3389479](https://github.com/jeroenzwart/istanbun/commit/3389479e8f11eeb1803b5ccba4eecc6cb34619ec))
- **checks:** run the tests on macOS too ([57b9cf8](https://github.com/jeroenzwart/istanbun/commit/57b9cf8a4f64df11b7017ca219ddfe795e44397d))
- **workflows:** publish with Node 26 ([ed4e044](https://github.com/jeroenzwart/istanbun/commit/ed4e04472c1865c1877b5564f119276af7f88ae5))

### Chores

- **deps:** update dependency @stylistic/eslint-plugin to v6 ([6d1359b](https://github.com/jeroenzwart/istanbun/commit/6d1359bd7cb3d50de2eb495d40a1d1747c3119bc))
## [1.0.3](https://github.com/jeroenzwart/istanbun/releases/tag/v1.0.3) (2026-10-09)

### Bug Fixes

- **cli:** stop .env values loaded for istanbun leaking into bun test ([4edde83](https://github.com/jeroenzwart/istanbun/commit/4edde838af23593f4a1910b2292ffd5fac9d712b))

### Continuous Integration

- **workflows:** rename CI workflow to Checks ([b9353de](https://github.com/jeroenzwart/istanbun/commit/b9353de4437cfa2829a028f90cec52ec13d43706))
## [1.0.2](https://github.com/jeroenzwart/istanbun/releases/tag/v1.0.2) (2026-10-08)

### Bug Fixes

- **cli:** forward non-istanbun arguments to bun test ([715fda0](https://github.com/jeroenzwart/istanbun/commit/715fda085c50aa5297e0a8bb72a4a477de37c7ff))

### Build System

- **deps:** add FTA to cap code complexity at 60 ([00e27bd](https://github.com/jeroenzwart/istanbun/commit/00e27bd5f83b426ed37b72f53434703ca1888a8a))
- **deps:** add Knip to report unused exports ([919d40d](https://github.com/jeroenzwart/istanbun/commit/919d40d3b1d6283141ebe780ab72f46e0916b245))
- **renovate:** automerge lock file maintenance ([ddc0952](https://github.com/jeroenzwart/istanbun/commit/ddc0952b4a73fe66144179882af597d0c2246464))
- **deps:** update to TypeScript 7 alongside the TypeScript 6 API ([bd01e7d](https://github.com/jeroenzwart/istanbun/commit/bd01e7d502badc872e8b7fca0caedf44ec1ec6fc))
- wait three days before installing or proposing new versions ([13803e2](https://github.com/jeroenzwart/istanbun/commit/13803e22074f9a3d26b951f8176258b53b500262))

### Chores

- **deps:** update dependency typescript to v7 ([71dfd4a](https://github.com/jeroenzwart/istanbun/commit/71dfd4a002b999ee315ee46209e2215c0ab1b289))
- **deps:** lock file maintenance ([c69076b](https://github.com/jeroenzwart/istanbun/commit/c69076b0138165698cdf80b1d168311d5ae12796))

### Styles

- **ci:** format the CodeQL workflow with Prettier ([5db3c2a](https://github.com/jeroenzwart/istanbun/commit/5db3c2a33f0f52a1d9ca153ee9d1d8da1bbe90a2))
## [1.0.1](https://github.com/jeroenzwart/istanbun/releases/tag/v1.0.1) (2026-10-07)

### Bug Fixes

- **renovate:** repair the invalid package rules in renovate.json ([5d21506](https://github.com/jeroenzwart/istanbun/commit/5d2150622a08664c86041dd9bfc58112bbcbda49))

### Build System

- scan dependencies with Socket's Bun security scanner ([6f984a9](https://github.com/jeroenzwart/istanbun/commit/6f984a9a4c7783ebbbf04dd88e2e4f437487cb40))
- **deps:** pin @types/bun to the minimum supported Bun version ([401b1e8](https://github.com/jeroenzwart/istanbun/commit/401b1e843f9efa88ff0f2633682d477ffc772c2b))

### Continuous Integration

- update actions to their Node 24 releases ([a493da7](https://github.com/jeroenzwart/istanbun/commit/a493da7ca207b52efa1d8c40cd5ab326f85736d3))
## [1.0.0](https://github.com/jeroenzwart/istanbun/releases/tag/v1.0.0) (2026-10-07)

### Features

- add istanbun command-line interface ([be08949](https://github.com/jeroenzwart/istanbun/commit/be08949ddc4a08b214547be59eeae39328cfd9fa))
- add Istanbun facade and public package exports ([ef20824](https://github.com/jeroenzwart/istanbun/commit/ef208246cc1a7327c5a4cac4d386210217ec22bd))
- run bun test with lcov output, optionally in watch mode ([e9d7b1b](https://github.com/jeroenzwart/istanbun/commit/e9d7b1bc34772867d73210a9f700da6e9a251df2))
- read bunfig coverage settings and plan the bun test invocation ([68da385](https://github.com/jeroenzwart/istanbun/commit/68da38550fa9a0d490763fd13660540ba7165188))
- write Istanbul reports from a coverage map ([02ab1d8](https://github.com/jeroenzwart/istanbun/commit/02ab1d8aafd3052d2005ebbedc7a6587401a1cf2))
- build Istanbul coverage maps from lcov records ([772bb7d](https://github.com/jeroenzwart/istanbun/commit/772bb7d00403a4d3775a7d6ee712e7ba8ef0bac3))
- parse lcov records including function and branch data ([181b5f6](https://github.com/jeroenzwart/istanbun/commit/181b5f69907919ce2f2a742ab8ee1f426fc8835a))
- add shared types and IstanbunError ([414ef78](https://github.com/jeroenzwart/istanbun/commit/414ef782fea90b02e32c8139f70db52662888728))

### Bug Fixes

- **runner:** return bun test's exit code when no lcov was written ([e7ee382](https://github.com/jeroenzwart/istanbun/commit/e7ee3828914051ed856cd70d13aa0f4b5f554a74))

### Documentation

- bring README and development guide up to date with CI and runner ([38daec8](https://github.com/jeroenzwart/istanbun/commit/38daec8c8ab6c8beb39e610c0ab730e8370a37a1))
- **readme:** add istanbun logo to the README header ([6da027d](https://github.com/jeroenzwart/istanbun/commit/6da027d56dfe1f8d701c31aae146fbc813f45517))
- add development guide and link it from the README ([eab5c42](https://github.com/jeroenzwart/istanbun/commit/eab5c42a3a2a5b121a47413f36b117e3fa35f713))
- add README ([3ad88bc](https://github.com/jeroenzwart/istanbun/commit/3ad88bc2c9a904414f9bf9c48d1e78711524f475))
- add istanbun design spec and implementation plan ([dfd6a44](https://github.com/jeroenzwart/istanbun/commit/dfd6a447cec9a121a1f6fb0f92562e09b0a5839d))

### Tests

- add unit tests for all modules ([8ba7d2a](https://github.com/jeroenzwart/istanbun/commit/8ba7d2a513883269d39f209c9d7d57e65c368592))

### Continuous Integration

- split the check job into parallel jobs with a shared, cached setup ([42c0bdd](https://github.com/jeroenzwart/istanbun/commit/42c0bdd8b05e0e878d75fba5612b354b781e1b7e))
- publish to npm and create a GitHub release on v* tags ([af16a55](https://github.com/jeroenzwart/istanbun/commit/af16a550d41b897d94764e788a49734cb423bb37))
- lint, typecheck, build and smoke test the CLI ([7dd6b81](https://github.com/jeroenzwart/istanbun/commit/7dd6b814f9835ded11db4311af688f3a262c1cf1))

### Chores

- add the GitHub repository to package.json ([2a77a57](https://github.com/jeroenzwart/istanbun/commit/2a77a57e12ab02a31fb3c98a528c00fdbaa7a020))
- **eslint:** enforce explicit comparisons, braces and typedefs ([0a43ca9](https://github.com/jeroenzwart/istanbun/commit/0a43ca96737e00eafa1f791528ffd9b57cb60c42))
- scaffold project with bunup, prettier and eslint ([a6550a2](https://github.com/jeroenzwart/istanbun/commit/a6550a2aa25032114e176b5dfb109c78931c353f))

### Styles

- format the Shipmark config with Prettier ([b4feb56](https://github.com/jeroenzwart/istanbun/commit/b4feb56836de2a2e67cabdef5134b89404d03070))
