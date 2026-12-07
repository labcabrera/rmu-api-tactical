# [0.10.0](https://github.com/labcabrera/rmu-api-tactical/compare/0.9.0...0.10.0) (2026-12-07)


### Bug Fixes

* **deps:** update mongoose to 9.13.2 ([c951823](https://github.com/labcabrera/rmu-api-tactical/commit/c951823c29f52066ff2739e5bbd31db04aaadc59))


### Features

* live stream of the changes of a tactical game ([2411968](https://github.com/labcabrera/rmu-api-tactical/commit/2411968c72ea45090e919a0c23c5eb2733e6b659))
* melee range of the attacks in the actor round response ([8e46377](https://github.com/labcabrera/rmu-api-tactical/commit/8e46377691d85479a0243cf48367f23021a38953))
* openapi 3.1 contract with descriptions, tags and location ([1a1fe75](https://github.com/labcabrera/rmu-api-tactical/commit/1a1fe75e72013e4d6c7d776ce31d2bdbaadd7425))
* opentelemetry traces, metrics and logs pushed over otlp ([8470ba3](https://github.com/labcabrera/rmu-api-tactical/commit/8470ba3a8529d752bbaeb3e3a529a5262c08af4f))

# [0.9.0](https://github.com/labcabrera/rmu-api-tactical/compare/0.8.0...0.9.0) (2026-11-11)


* feat!: attack size scales damage and records the critical shift (spec 075) ([1dde527](https://github.com/labcabrera/rmu-api-tactical/commit/1dde5271498f60fcaea3a9048179b8b0640521cf))


### Bug Fixes

* **actions:** drop the unknown animal-training skill from Animal Empathy (spec 079, phase 9) ([deb3a96](https://github.com/labcabrera/rmu-api-tactical/commit/deb3a96d94f6ba5f3aff7598298da52ee5cc05ac))
* **actions:** free movement adds fatigue per phase spanned (spec 080) ([cd0557b](https://github.com/labcabrera/rmu-api-tactical/commit/cd0557baa85f20577a2bb7d96c63820d3e849e02))
* **actions:** free movement AP profile is 0-0 (spec 080, phase 3) ([42fc203](https://github.com/labcabrera/rmu-api-tactical/commit/42fc2035537957d046693eb6f0083e029d3d24fe))
* aiming lost on any other declaration and used only by the aimed shot (spec 076) ([60b1652](https://github.com/labcabrera/rmu-api-tactical/commit/60b165211b0e7c898f6b486dc297a94ba7bc4c3d))
* **combat:** a negative skill adds no further penalty to a modifier ([8853d9b](https://github.com/labcabrera/rmu-api-tactical/commit/8853d9be6f101ebae303d3c3d8ab2a2e298cc467))
* **combat:** negative Footwork does not add to the pace penalty ([91555d4](https://github.com/labcabrera/rmu-api-tactical/commit/91555d4c9ecbb65d15080659387f1b404ef06427))
* endurance roll takes the armor maneuver penalty of the sheet (spec 077, phase 4) ([152a9f3](https://github.com/labcabrera/rmu-api-tactical/commit/152a9f32a6439291251ffb194d6ed653887fc6f5))
* maneuvers default to the ambient light of the game (spec 076) ([2fd5e47](https://github.com/labcabrera/rmu-api-tactical/commit/2fd5e475f57f45639c6bd44000957120c4406f5b))
* **psychology:** a fallen leader gives no fear bonus ([cdfc402](https://github.com/labcabrera/rmu-api-tactical/commit/cdfc4021b7401cad309a23f59cf117a1a88b5769))
* unbalancing critical for failed moving maneuvers and 12-round poison minute (spec 079, phase 1) ([f77bb98](https://github.com/labcabrera/rmu-api-tactical/commit/f77bb98b27e4aeba539162a624e8fae011b3cc92))


### Features

* accept global npcs in tactical games (spec 073) ([eb2a416](https://github.com/labcabrera/rmu-api-tactical/commit/eb2a4162eabd79cd9d8c4f64f73878206783b527))
* **actions:** declare retroactively in a past phase of the round ([5ccd95d](https://github.com/labcabrera/rmu-api-tactical/commit/5ccd95df1f568cb117677676ec0632f6c07b7398))
* **actions:** free movement without AP or instant, run cap and auto pace penalty (spec 080) ([10f969d](https://github.com/labcabrera/rmu-api-tactical/commit/10f969dd1cf4c3580a5d8b4dcc06aad65f1335d1))
* **actions:** no attack without OB, a parry lowers prepared attacks (spec 082) ([0603c3d](https://github.com/labcabrera/rmu-api-tactical/commit/0603c3dca42f6a88fd2528a90379f72305f0a37e))
* **actions:** normal movement by AP, dash rules, round limit, backwards and prone (spec 081) ([a15c20a](https://github.com/labcabrera/rmu-api-tactical/commit/a15c20a78e93901f51a122819570cc5b37bf2e99))
* **actor-rounds:** shared OB margin for several attacks and parries (spec 082) ([125e737](https://github.com/labcabrera/rmu-api-tactical/commit/125e737f1dfaf48d07ab8fd6b75ce3368d3e5def))
* **alerts:** resolved alerts stay in their round with their result (workspace spec 087) ([937c1cc](https://github.com/labcabrera/rmu-api-tactical/commit/937c1cc5f6806aa4536f2382bd17bb18fcc2e6fc))
* armor encumbrance and effective size from the sheet (spec 077, phase 1) ([7897d7f](https://github.com/labcabrera/rmu-api-tactical/commit/7897d7f7f2355203ecf5a3292d790d80d0e5e030))
* combat gaps of block A of Core Law (spec 079, phase 2) ([aa66e9d](https://github.com/labcabrera/rmu-api-tactical/commit/aa66e9d8031958aa5109377eb42508c1350f90a5))
* combat talent maneuvers, aiming, roll profile and luck talents (spec 076, phase 3) ([ffe6d96](https://github.com/labcabrera/rmu-api-tactical/commit/ffe6d966e42372e011ccbd5fb43e06f2accf3ada))
* **combat:** count OB from when it is committed and lower initiative ([20ac6c4](https://github.com/labcabrera/rmu-api-tactical/commit/20ac6c43b162934989ba9207e7d4cf94dc577fc6))
* **combat:** roll the Combat Training maneuver of a parry ([a937b52](https://github.com/labcabrera/rmu-api-tactical/commit/a937b527acd62145faa3d8838fd75f90ca1f9033))
* concentration doubles the AP of other actions (spec 077, phase 2) ([202504c](https://github.com/labcabrera/rmu-api-tactical/commit/202504c9aa5fa17526dd386b941e22ae5e2343c5))
* critical location decides the armor of piecemeal targets (spec 077, phase 1) ([084ae47](https://github.com/labcabrera/rmu-api-tactical/commit/084ae475cb79de403a36b751fd206929200bfa39))
* extra sense against unseen targets and light sensitivity in combat (spec 076, phase 4) ([1dc21ee](https://github.com/labcabrera/rmu-api-tactical/commit/1dc21ee11a823927e003f7dd0046e407b0d6e0a2))
* extreme temperatures, held breath and suffocation, and fog (spec 079, phase 6) ([9ec2676](https://github.com/labcabrera/rmu-api-tactical/commit/9ec26760f89a7037273132e9bd0c5033b8745796))
* falls and falling objects as hazard attacks (spec 077, phase 4) ([a4a84b3](https://github.com/labcabrera/rmu-api-tactical/commit/a4a84b31402da6df1991e7ac19a81fde3c755aa7))
* fatigue recovery and round trip with strategic (spec 077, phase 4) ([411c12f](https://github.com/labcabrera/rmu-api-tactical/commit/411c12fbd273b21a587491ed53cf3a05790cd6c7))
* firing into melee, disarm and subdual attacks (spec 079, phase 3) ([6580808](https://github.com/labcabrera/rmu-api-tactical/commit/65808085780a9fb1f9d45d7582c43933646e0c2e))
* **games:** sides of a tactical game and psychology rules option ([4f225ac](https://github.com/labcabrera/rmu-api-tactical/commit/4f225acc66bc190af98a62baea55e044f94de963))
* **games:** strategic members and faction players in tactical games ([7befc20](https://github.com/labcabrera/rmu-api-tactical/commit/7befc2043f2bd0d66e39e06e431bde8f8b82b043))
* grapple penalty, escape and release (spec 077, phase 2) ([d9d72f8](https://github.com/labcabrera/rmu-api-tactical/commit/d9d72f8dc846c15d5bf686c99b996bb7635d6add))
* lost limbs, emergency amputation and revival of the dead (spec 079, phase 5) ([ceb87fa](https://github.com/labcabrera/rmu-api-tactical/commit/ceb87fa3283bce1c3617df917673a1777d081431))
* magical talents in spell casting and Iron Will (spec 077, phase 3) ([1b54cd3](https://github.com/labcabrera/rmu-api-tactical/commit/1b54cd33e55af8abb85edc77f9be764dca2227b2))
* **movement:** a normal movement may choose its pace ([b06c9df](https://github.com/labcabrera/rmu-api-tactical/commit/b06c9df3fd848829b44be3f0fe12b732d3049e17))
* npc talents with a catalog id become actor round traits (spec 076, phase 4) ([07d477e](https://github.com/labcabrera/rmu-api-tactical/commit/07d477ea89c669aa6ddb93ff6466f9e68ad72228))
* **psychology:** fear by side, house triggers and the end of the fear ([aec92e1](https://github.com/labcabrera/rmu-api-tactical/commit/aec92e1e0c70677c191e0375b933cfea3e89dbb3))
* reactions, draw costs, combat effects and critical reroll (spec 076, phase 2) ([0b5e66e](https://github.com/labcabrera/rmu-api-tactical/commit/0b5e66ea2157fdbe8861b6344b6ff5a7f98e856a))
* resolvable critical alerts (spec 077, phase 4) ([b22f6b4](https://github.com/labcabrera/rmu-api-tactical/commit/b22f6b480722bc8f624db009a15a025c375f7714))
* senses, vision talents and ambient light in perception, tracking and movement (spec 076) ([65d855f](https://github.com/labcabrera/rmu-api-tactical/commit/65d855fab299de2b0de53fd4f487d635f797a54c))
* shield maneuver from the second attack (spec 077, phase 2) ([206d257](https://github.com/labcabrera/rmu-api-tactical/commit/206d2571420d81bfaf01c490f6221e6085e44443))
* skill aids, feats of strength, adrenal moves and Magical Expertise (spec 079, phase 4) ([61c5bef](https://github.com/labcabrera/rmu-api-tactical/commit/61c5bef822adff0befde8578221ffcd9cee6b4ea))
* talents block D in combat, maneuvers and environment (spec 079, phase 7) ([a6e5ce5](https://github.com/labcabrera/rmu-api-tactical/commit/a6e5ce51e12ed6e9be4d277fe10abcdff5f945a5))


### BREAKING CHANGES

* the attack table damage is now multiplied by the Hit Multiplier of
the attack size (spec 007 and spec 033 left it unscaled), and attackTableEntry
stores the scaled damage and the shifted severity.

# [0.8.0](https://github.com/labcabrera/rmu-api-tactical/compare/0.7.2...0.8.0) (2026-11-02)


### Bug Fixes

* accept a partial patch of a tactical game and keep the fatigue modifiers in place ([5248f4e](https://github.com/labcabrera/rmu-api-tactical/commit/5248f4e27fa6fd57357a91c1f61f0dff7278c8b0))
* **actions:** match the skill specialization by its key ([65783cd](https://github.com/labcabrera/rmu-api-tactical/commit/65783cdb8a452f2ac000707ff17298495c35bb69))
* **actor-rounds:** identify the spent poison coating by its appliedAt ([3e32b6b](https://github.com/labcabrera/rmu-api-tactical/commit/3e32b6bfc4458d4f89010cfc4b850483a5286579))
* align injury treatments with Core Law chapter 13 (spec 022, D1-D2, D4-D5, D7-D8) ([dd78f3f](https://github.com/labcabrera/rmu-api-tactical/commit/dd78f3fbe98276cc085a9d0ce17039a7fdea39e6))
* allow changing the critical roll until the attack is applied ([1e62822](https://github.com/labcabrera/rmu-api-tactical/commit/1e62822d6ec78abe8e072ceba4ecfeed6170dae0))
* answer 404 to a game or an actor round that does not exist ([7ab6a03](https://github.com/labcabrera/rmu-api-tactical/commit/7ab6a039f9ec13e4fa97fb88f42c44b1e38c6d08))
* attack roll fumble on the unmodified die and npc shield by type ([064e3dd](https://github.com/labcabrera/rmu-api-tactical/commit/064e3dd2f8fbc9d4ade0dbd09ad711b6e5d00073))
* **auth:** forward the caller's token to the other APIs ([683d19f](https://github.com/labcabrera/rmu-api-tactical/commit/683d19f217a78386d5f846e3ed24788fc552d195))
* check only mongo and memory in the health check ([9204be9](https://github.com/labcabrera/rmu-api-tactical/commit/9204be9beb4f8fe888831b0b09f7a289aeabed96))
* **combat:** check the breakage on every die and send the weapon coatings ([30422ce](https://github.com/labcabrera/rmu-api-tactical/commit/30422ce85c6a1ff6bfb08eafbb7d7b2d8fb5280f))
* default the port to the one of tactical ([7f121f6](https://github.com/labcabrera/rmu-api-tactical/commit/7f121f6227248a64c536f0a55e965cc6ca445bef))
* delayed unconsciousness and applying an unprepared attack (spec 034) ([a9f6cd5](https://github.com/labcabrera/rmu-api-tactical/commit/a9f6cd5515480405fef6c407aea609c8ed4b606f))
* **docker:** keep tests out of the image build so dist/main.js exists ([31217f6](https://github.com/labcabrera/rmu-api-tactical/commit/31217f6cea85156dde8c5f469ec918cb998fc4a6))
* drop the deprecated errorCode alias from error bodies ([127700f](https://github.com/labcabrera/rmu-api-tactical/commit/127700f0129bd008898e4e6c8955f954f84f716f))
* heal a poisoning when its last stage ends (spec 042) ([c7188f0](https://github.com/labcabrera/rmu-api-tactical/commit/c7188f028ecff254ccf678eb06b07c9606da5d88))
* read the characters of a game from the strategic page ([616ff97](https://github.com/labcabrera/rmu-api-tactical/commit/616ff976fb083aea7251ef3324887bff2de51ac9))
* report failed calls to other APIs instead of a generic 500 ([732ecdb](https://github.com/labcabrera/rmu-api-tactical/commit/732ecdb81a21dd43820822b0dc52113585438c44))
* report no AP penalty for free actions (spec 030) ([a1905c9](https://github.com/labcabrera/rmu-api-tactical/commit/a1905c974060e9dd79cc58475b38ef3b02beb103))
* send the error path without the query string ([48a2bae](https://github.com/labcabrera/rmu-api-tactical/commit/48a2bae8e725b0494014619ee848875b08f6c0c6))
* send the injury severity as a translation key in the medical params ([94fd00d](https://github.com/labcabrera/rmu-api-tactical/commit/94fd00da386efba1a41a2cecdb0c863e123bd63a))
* send translation keys in the medical difficulty params ([fdd5658](https://github.com/labcabrera/rmu-api-tactical/commit/fdd5658b5ce9f18b7a3a56649841999cbb46b43d))
* skip the write and the event of an action patch without changes ([1935dea](https://github.com/labcabrera/rmu-api-tactical/commit/1935deaadba27ab9f86f8a4650b96c04bbfa4bdc))
* subtract the OB of each attack one after another ([dc6d7ee](https://github.com/labcabrera/rmu-api-tactical/commit/dc6d7eee34607f5972530a6aac3c592cf58b9c63))
* **validation:** drop implicit conversion and type the nested bodies explicitly ([02fed16](https://github.com/labcabrera/rmu-api-tactical/commit/02fed16b06db8e25b4813f1765ac751bb6f77142))


### Features

* **actions:** action point capacity, ledger, readiness, forced resolution and carry-over (spec 011) ([f2cac1a](https://github.com/labcabrera/rmu-api-tactical/commit/f2cac1a2222900ae1125ed64c90d94b036b16c13))
* **actions:** complete actions without rolls ([6db9bf0](https://github.com/labcabrera/rmu-api-tactical/commit/6db9bf03a39b55953a825dc469c829a109ce3851))
* **actions:** injury and fear pace limits, wound reopening on exertion (spec 068) ([4c73fd2](https://github.com/labcabrera/rmu-api-tactical/commit/4c73fd2e16c9dd5af292dbb9c80d24abf794a9b7))
* **actions:** medical and use_item actions, fear limits and upkeep fear alerts (spec 068) ([39a55ad](https://github.com/labcabrera/rmu-api-tactical/commit/39a55ad207fdf73d36af33107a732d449772a7cf))
* **actor-rounds:** accept the crafting, repair and catalog item modifiers (spec 023) ([6a913ae](https://github.com/labcabrera/rmu-api-tactical/commit/6a913ae291cb5a6416686263abdc8d970c4c8c20))
* **actor-rounds:** healing combat rules from core and injury limits (spec 068) ([fcdeaa9](https://github.com/labcabrera/rmu-api-tactical/commit/fcdeaa9366b36077f60a614bb0aa7cef3af70094))
* **actor-rounds:** herbs in combat (spec 062) ([888bada](https://github.com/labcabrera/rmu-api-tactical/commit/888bada96a84d4b674b9fa6a89d667b5c8eb2865))
* add a timeout to the calls to other APIs ([9a99eb2](https://github.com/labcabrera/rmu-api-tactical/commit/9a99eb2df439d0f8abcb052afd8db6298164e78d))
* add the fear resistance roll of an actor (spec 022, decision 8) ([bdee9dd](https://github.com/labcabrera/rmu-api-tactical/commit/bdee9dd3fa8ace159aacd5f3a592686dcb3a5ef4))
* add the items of the actor and the breakage check of the dashboard ([acac349](https://github.com/labcabrera/rmu-api-tactical/commit/acac3490a64cc2fe52db90b62bff65f6676a9b46))
* adopt the api-core HTTP contract and repository (spec 020) ([49cc245](https://github.com/labcabrera/rmu-api-tactical/commit/49cc245109eed2bb90c074fb0c8fd85be77df9df))
* adrenal focus maneuver to enter and leave the frenzy (spec 040) ([fcb4baf](https://github.com/labcabrera/rmu-api-tactical/commit/fcb4baf6e0e40d6b87778b877f6bc5d93156daba))
* apply item breakage in combat and send it with the game outcome ([a9e0f85](https://github.com/labcabrera/rmu-api-tactical/commit/a9e0f85a3d9143e0c3be20380786a6086439bf58))
* **auth:** validate token issuer and audience ([c7479a8](https://github.com/labcabrera/rmu-api-tactical/commit/c7479a862a55cc23f6e765664b85a9a241756d19))
* cast spells in the tactical game (spec 030) ([a419de2](https://github.com/labcabrera/rmu-api-tactical/commit/a419de2e92b154209769d2bde60ccf1f821c0ff8))
* check who manages, reads and plays a tactical game ([b35c649](https://github.com/labcabrera/rmu-api-tactical/commit/b35c649883ff49dbb400ded006611fadde87800c))
* **combat:** align combat resolution with the core law rules ([0087e84](https://github.com/labcabrera/rmu-api-tactical/commit/0087e84a10903dcefe10034cc9f251c6df97cb6c))
* **combat:** apply character talents in combat ([e15bb52](https://github.com/labcabrera/rmu-api-tactical/commit/e15bb5222781aed30cc603eb8efd36f152735c51))
* **combat:** companion non-violent, pain, stun resistance and graceful gait (spec 039) ([4abec66](https://github.com/labcabrera/rmu-api-tactical/commit/4abec66ced6c35747a0863c46befe506767b61dd))
* **combat:** compute attacks with a plugin engine instead of rmu-api-attack ([4d64cd6](https://github.com/labcabrera/rmu-api-tactical/commit/4d64cd6524acbe58c29afcee96a7fd4fc2ad263d))
* effects of the critical and fumble texts (spec 034, phase 4) ([5bf8287](https://github.com/labcabrera/rmu-api-tactical/commit/5bf82874fedeca02de3e47615038616cec1b35a9))
* explain combat rules with references, inputs, skipped rules and parry breakdown ([9f73eda](https://github.com/labcabrera/rmu-api-tactical/commit/9f73eda9f3404c0de6656864d51ec129aabfa451))
* explain maneuver, spell, medical and resistance rolls ([d88a98e](https://github.com/labcabrera/rmu-api-tactical/commit/d88a98ef425e5b4f4b7b15b29fc33038e67741f4))
* fighting style critical options and maneuver bonuses (spec 032) ([fe973e0](https://github.com/labcabrera/rmu-api-tactical/commit/fe973e08b18697cea174a0fec9c387032ac40ed0))
* fighting styles in the tactical game (spec 032) ([61a508a](https://github.com/labcabrera/rmu-api-tactical/commit/61a508a8531758b740794857b305202405a95b5a))
* **games:** outcome with items consumed, temporary modifiers and finished treatments (spec 068) ([e661466](https://github.com/labcabrera/rmu-api-tactical/commit/e66146634be25ecedf7e9dfd3a39c7da395f4188))
* **games:** sort the game list by name or creation date ([1f09261](https://github.com/labcabrera/rmu-api-tactical/commit/1f09261da897c40d64f2a6d8c96baa763dd0c6b6))
* get /v1/info and admin /v1/stats ([7ed9b32](https://github.com/labcabrera/rmu-api-tactical/commit/7ed9b3257b51e0fc3eaa68d3dcf1402e0319b18e))
* injuries, treatments, hit points log, game finish and apply to strategic (spec 013) ([dc1364d](https://github.com/labcabrera/rmu-api-tactical/commit/dc1364da3661341ff888b6312b51431697736dec))
* **maneuvers:** base and skill modifiers for maneuver rolls ([4d752f7](https://github.com/labcabrera/rmu-api-tactical/commit/4d752f7d8db247ede7eaa7a4be4f1cf8a884c1ff))
* **maneuvers:** leave out reference-only maneuver modifiers ([d3353ce](https://github.com/labcabrera/rmu-api-tactical/commit/d3353cef820937a042c9ab04f7ca094ae2811079))
* natural haste, frenzy state and frenzy hits in actor rounds (spec 040) ([a15284b](https://github.com/labcabrera/rmu-api-tactical/commit/a15284b2f5f8dfaf35490397f599d37aaa35a013))
* npc actors fight from the stat block of their npc ([c5f265f](https://github.com/labcabrera/rmu-api-tactical/commit/c5f265f198100e9376e3ce0abd0ae5a5a1814a2f))
* npc specimens, faction npcs and the environment faction of a game ([4620cb6](https://github.com/labcabrera/rmu-api-tactical/commit/4620cb6b0cc39790ec28fe43e6b5196c1e2d1303))
* physical resistance roll of a frenzy-dying actor (spec 040) ([68416c1](https://github.com/labcabrera/rmu-api-tactical/commit/68416c1764c527aa5bd1a8c8fa0cd98df7af8536))
* poisonings, poison rr, antidotes and coated weapons (spec 042) ([0ecb77d](https://github.com/labcabrera/rmu-api-tactical/commit/0ecb77d69efe82bc3f8fd14045506e18d60b5de3))
* **psychology:** add fear, morale and rally checks of a group ([b89f7d8](https://github.com/labcabrera/rmu-api-tactical/commit/b89f7d80e0b1758db778b8f1e0d3f022e65d1ecf))
* **psychology:** fear effects, fright levels, dropped items and tourniquets (spec 068) ([b773127](https://github.com/labcabrera/rmu-api-tactical/commit/b773127a30b162fcc09374e063927c109e78a8a9))
* read the attack tables without size (spec 033) ([7ebe659](https://github.com/labcabrera/rmu-api-tactical/commit/7ebe65963b12ba09bed65fb241688a10369e051a))
* resolve attack spells with the attack flow (spec 030, phase 4) ([55bf37f](https://github.com/labcabrera/rmu-api-tactical/commit/55bf37f0cedc9f93c7ce04065fa735d667045385))
* resolve the critical alert of a fumble (spec 034, phase 4) ([c3aa348](https://github.com/labcabrera/rmu-api-tactical/commit/c3aa34877dbd28f24e22935d89baf9c1be8534c6))
* resolve Trading, Leadership and social targets by core's profiles (spec 022) ([afcc075](https://github.com/labcabrera/rmu-api-tactical/commit/afcc0757ae266445ef33a7c1472d7941d03a9214))
* skip npc attacks with no attack table ([4de58b2](https://github.com/labcabrera/rmu-api-tactical/commit/4de58b2bbadd701d32a391bf33061cd38381e442))
* survival instinct and frenzy combat plugins (spec 040) ([e8315a7](https://github.com/labcabrera/rmu-api-tactical/commit/e8315a7269472d43b47f977a847ef65bbdf4a07a))
* take the event producer from the kafka client id ([c1dad4a](https://github.com/labcabrera/rmu-api-tactical/commit/c1dad4a9066403654aaf523f69cd07afdd3961bb))
