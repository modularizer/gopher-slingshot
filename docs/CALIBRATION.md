# Phone aiming and calibration

Phone tilt is generally easier to measure than absolute heading. Indoor magnetic interference can be large; no universal one-degree promise. Validate on actual devices before competitive claims.

## Flow

1. Request motion/orientation permission from a user gesture over HTTPS; location permission separately and only if needed. Handle denied, unavailable, null or stale sensor data and offer manual/mouse fallback.
2. Explain figure-eight calibration as magnetometer assistance, not a guarantee of true north.
3. Show local satellite map if available; let user mark their actual standing point or draw a line along a wall/street. For a directed line, choose which endpoint they face (180-degree ambiguity). A long reference baseline is preferable to short GPS-derived bearings.
4. Ask player to align a clearly indicated phone axis along that real reference. Capture a stable sample window; compute reference true bearing and heading correction. A second wall or visible target can validate residuals. Support multiple references, reject outliers, show uncertainty. Do not infer heading from map selection alone.
5. During gameplay, track relative rotation with available fused orientation/gyro. Avoid blindly trusting magnetic heading after calibration. Browser APIs differ; feature-detect, handle iOS webkitCompassHeading and absolute vs relative orientation, screen rotation and device axes. Never assume raw alpha is true north.
6. Show clear calibration quality and age; warn on drift, stale data, screen rotation or changed device; recalibrate between rounds if needed. Offline use saved or manually entered reference bearing, not mandatory imagery.

## Engineering

Controller adapter produces timestamped normalized orientation, reference frame, quality flags and calibration version. Use quaternion or rotation-matrix transforms to avoid Euler discontinuities; normalize and test screen orientations. Separate tilt from heading correction; avoid double-applying OS sensor fusion. Capture release-time pose with explicit interpolation/freshness policy. Do not use device motion to change power unless configured. Never persist continuous sensor streams by default.

## Device test matrix

Real iPhone Safari and installed PWA, Android Chrome and installed PWA, desktop pointer. Test permission refusal, portrait/landscape, indoor steel/magnets, known outdoor bearing, four cardinal directions, steep up/down, rapid rotation, return-to-reference drift, background/resume and stale sensor handling. Record device/browser, reference uncertainty, median/p95 heading and elevation errors and session duration. Do not invent results. Set competitive tolerance only after evidence.

## In-app calibration (compass menu, phone with motion)

The round screen's compass menu has **Calibrate compass…**. Step 1 explains the figure-eight; browsers cannot trigger the OS compass calibration, so it only shows the live raw heading. Step 2 is a landmark wizard on an optional online satellite map: confirm or drag "You" (device location is requested when the dialog opens), tap and lock in an object, point the phone's top edge at it while flat (1.2 s window), then stand the phone upright and capture through the rear camera with a crosshair (0.5 s window). The camera axis comes from `projectCameraAxis`. Captures are rejected if the phone wobbles over 6° or the pose is wrong. Then do another landmark or apply. Choose **far** objects (peaks, towers, ridges; 2 km or more is ideal, under 500 m is flagged) in **different directions**: a tap slip of 10 m is 6° at 100 m but 0.6° at 1 km.

Fit (`compassSwing.ts`, unit tested on synthetic distortions): a compass swing. Heading error is modelled as a constant plus once-round (hard iron) and twice-round (soft iron) terms over the raw heading. 1–3 landmarks give the constant; 4 or more with no gap over 140° add the once-round terms; 6 or more with no gap over 100° add the twice-round terms. Clustered landmarks fall back to the constant rather than extrapolating. Landmarks over 15° from the fitted curve are set aside. Tilt is fitted from the flat (top edge) and upright (camera) captures, which correct in opposite senses. The correction and curve are stored locally with their time and expire after 24 h; no sensor stream or location is stored or sent.

Separately, with motion aiming on, dragging round the compass pedestal turns the whole podium (up to ±15°) while a fixed pink marker and dial line stay at the sensor's old north. Confirm shifts the heading correction by the turn (clockwise turn means smaller heading); Cancel puts the podium back. Firing waits for the decision.

Evidence status: unit tests and typecheck/lint only. Not yet measured on a real iPhone or Android; drag direction and the satellite tile service terms still need device and legal review.

## Phone motion: switching between Launch and Dig

The shot follows the physical top edge of the phone, regardless of whether the browser rotates the screen. Point the top down to select Dig, pull the gopher up, then tap **Dig**. Point up and pull down to load a Launch. A loaded shot keeps its heading and pitch while the phone stays in that mode; tilting across the horizon far enough to leave the existing level deadband releases that lock. An in-progress motion pull cannot be committed in the opposite mode. The small normal-motion deadband still prevents mode changes from jitter at level.

Regression: on the first round, repeat the downward tilt both from a fresh aim and after loading an air shot. Change the emulated viewport orientation to 180° while tilting down. Check that the old Launch action disappears, the pull-up hint appears, an emulated touch swipe exposes Dig and activating it advances to round results. Unit coverage also checks that shallow or same-mode readings preserve a loaded aim. A browser with injected movement is not a physical Android or iPhone test.

### When tilt and compass arrive separately

The ordinary orientation stream can have fresh physical pitch even if the absolute compass stream is silent or stale. The game now accepts that pitch separately, prefers a fresh absolute bearing, and can use relative bearing when that is all the browser sends. Calibrated pitch cannot turn an unmistakable downward tilt into a launch. The pre-game motion check and diagnostics use the same reader as live aiming. This is not a claim of physical-device validation.

The launch view also keeps its screen upright across a pitch reversal. With portrait rotation locked, tilting from +45° to −45° previously applied a half-turn to the view even though the shot was still aimed north. Regression: hold north, tilt through level with the display at 0° and at 180°, and verify that the saved shot bearing remains north, the camera does not invert, and a pull up fires a dig.
