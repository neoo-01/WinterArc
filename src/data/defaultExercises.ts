/**
 * @file src/data/defaultExercises.ts
 * Built-in default exercise library, 7-day split templates, and default water bottle presets seeded for new accounts.
 *
 * Links:
 * - Imports: src/types.ts
 * - Imported by: src/context/GymDataContext.tsx
 * - Tests: src/data/seedCheck.test.ts, src/utils/search.test.ts
 * - Note: Seeded by GymDataContext.createInitialSeedBundle(). Covered by src/data/seedCheck.test.ts.
 */
import type { BottlePreset, DayTemplate, ExerciseItem } from '../types';

export type SeedExercise = Omit<ExerciseItem, 'uid'>;

export const DEFAULT_EXERCISES: SeedExercise[] = [
  // Chest (15)
  { id: 'pushups', name: 'Pushups', category: 'Chest', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Keep core braced and chest to floor.', isCustom: false, hidden: false },
  { id: 'incline_pushups', name: 'Incline Pushups', category: 'Chest', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Hands on bench or elevated bar.', isCustom: false, hidden: false },
  { id: 'chest_press_machine', name: 'Chest Press Machine', category: 'Chest', type: 'Machine', machineName: 'Seated Chest Press', imageUrl: '', notes: 'Adjust seat so handles align with mid-chest.', isCustom: false, hidden: false },
  { id: 'incline_chest_press', name: 'Incline Chest Press', category: 'Chest', type: 'Machine', machineName: 'Incline Plate-Loaded / Seated Chest Press', imageUrl: '', notes: 'Set seat height so handles align with upper chest; press smoothly and control the stretch.', isCustom: false, hidden: false },
  { id: 'pec_dec', name: 'Pec Dec (Chest Fly)', category: 'Chest', type: 'Machine', machineName: 'Pec Deck Fly Machine', imageUrl: '', notes: 'Slight bend in elbows, squeeze at center.', isCustom: false, hidden: false },
  { id: 'incline_db_press', name: 'Incline Dumbbell Press', category: 'Chest', type: 'Free weight', machineName: '', imageUrl: '', notes: '30-45 degree bench angle.', isCustom: false, hidden: false },
  { id: 'flat_db_press', name: 'Flat Dumbbell Press', category: 'Chest', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Control the eccentric for 2 seconds.', isCustom: false, hidden: false },
  { id: 'cable_crossover', name: 'Cable Crossover', category: 'Chest', type: 'Cable', machineName: 'Dual Cable Pulley', imageUrl: '', notes: 'Step forward for steady tension.', isCustom: false, hidden: false },
  { id: 'barbell_bench_press', name: 'Barbell Bench Press', category: 'Chest', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Retract shoulder blades, lower bar to mid-chest.', isCustom: false, hidden: false },
  { id: 'incline_barbell_bench', name: 'Incline Barbell Bench Press', category: 'Chest', type: 'Free weight', machineName: '', imageUrl: '', notes: '30-degree incline, lower bar to upper chest.', isCustom: false, hidden: false },
  { id: 'decline_barbell_bench', name: 'Decline Barbell Bench Press', category: 'Chest', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Controlled descent to lower chest.', isCustom: false, hidden: false },
  { id: 'decline_db_press', name: 'Decline Dumbbell Press', category: 'Chest', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Press dumbbells together over lower chest.', isCustom: false, hidden: false },
  { id: 'db_chest_fly', name: 'Dumbbell Chest Fly', category: 'Chest', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Wide arc with soft elbows, feel chest stretch.', isCustom: false, hidden: false },
  { id: 'chest_dips', name: 'Chest Dips', category: 'Chest', type: 'Bodyweight', machineName: 'Parallel Dip Bars', imageUrl: '', notes: 'Lean torso slightly forward for lower-chest focus.', isCustom: false, hidden: false },
  { id: 'smith_bench_press', name: 'Smith Machine Bench Press', category: 'Chest', type: 'Machine', machineName: 'Smith Machine', imageUrl: '', notes: 'Align bench so bar touches mid-chest cleanly.', isCustom: false, hidden: false },

  // Biceps (13)
  { id: 'dumbbell_curl', name: 'Dumbbell Curl', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Avoid swinging torso.', isCustom: false, hidden: false },
  { id: 'hammer_curl', name: 'Hammer Curls', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Neutral palms facing each other to hit biceps and brachialis.', isCustom: false, hidden: false },
  { id: 'barbell_curl', name: 'Barbell Curl', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Shoulder-width grip.', isCustom: false, hidden: false },
  { id: 'preacher_curl', name: 'Preacher Curl', category: 'Biceps', type: 'Machine', machineName: 'Preacher Bench / Curl Machine', imageUrl: '', notes: 'Full stretch without locking out violently.', isCustom: false, hidden: false },
  { id: 'seated_bicep_curl_machine', name: 'Seated Bicep Curl Machine', category: 'Biceps', type: 'Machine', machineName: 'Seated Forearm-Pad Arm Curl Machine (5/10/15 kg Stack)', imageUrl: '', notes: 'Sit on the bench, rest forearms on the pad, grab the bar, and curl. Adjust weight stack in 5, 10, or 15 kg increments.', isCustom: false, hidden: false },
  { id: 'cable_curl', name: 'Cable Curl', category: 'Biceps', type: 'Cable', machineName: 'Low Cable Straight Bar', imageUrl: '', notes: 'Constant tension at bottom and top.', isCustom: false, hidden: false },
  { id: 'cross_body_hammer_curls', name: 'Cross-Body Hammer Curls', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Curl dumbbell across torso toward opposite shoulder.', isCustom: false, hidden: false },
  { id: 'cable_rope_hammer_curls', name: 'Cable Rope Hammer Curls', category: 'Biceps', type: 'Cable', machineName: 'Low Cable Rope', imageUrl: '', notes: 'Keep wrists neutral and elbows pinned at sides.', isCustom: false, hidden: false },
  { id: 'incline_db_curl', name: 'Incline Dumbbell Curl', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: '45-degree bench for deep long-head bicep stretch.', isCustom: false, hidden: false },
  { id: 'concentration_curl', name: 'Concentration Curl', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Brace elbow against inner thigh, strict squeeze at top.', isCustom: false, hidden: false },
  { id: 'ez_bar_curl', name: 'EZ-Bar Curl', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Angled grip reduces wrist strain.', isCustom: false, hidden: false },
  { id: 'spider_curl', name: 'Spider Curl', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Chest supported face-down on incline bench, arms vertical.', isCustom: false, hidden: false },
  { id: 'reverse_barbell_curl', name: 'Reverse Grip Barbell Curl', category: 'Biceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Overhand grip targeting brachialis and forearms.', isCustom: false, hidden: false },

  // Triceps (11)
  { id: 'tricep_pushdown', name: 'Tricep Pushdown', category: 'Triceps', type: 'Cable', machineName: 'High Cable Rope / Bar', imageUrl: '', notes: 'Keep elbows pinned to ribs.', isCustom: false, hidden: false },
  { id: 'overhead_db_ext', name: 'Overhead Dumbbell Extension', category: 'Triceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Full long-head stretch behind head.', isCustom: false, hidden: false },
  { id: 'skull_crushers', name: 'Skull Crushers', category: 'Triceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'EZ-bar or dumbbells to forehead/behind head.', isCustom: false, hidden: false },
  { id: 'dips', name: 'Dips', category: 'Triceps', type: 'Bodyweight', machineName: 'Parallel Dip Bars', imageUrl: '', notes: 'Stay upright for tricep emphasis.', isCustom: false, hidden: false },
  { id: 'bench_dips', name: 'Bench Dips', category: 'Triceps', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Hands on flat bench behind hips.', isCustom: false, hidden: false },
  { id: 'rope_tricep_pushdown', name: 'Rope Tricep Pushdown', category: 'Triceps', type: 'Cable', machineName: 'High Cable Rope', imageUrl: '', notes: 'Flare rope ends apart at bottom lockout.', isCustom: false, hidden: false },
  { id: 'overhead_cable_tricep_ext', name: 'Overhead Cable Tricep Extension', category: 'Triceps', type: 'Cable', machineName: 'Cable Rope Attachment', imageUrl: '', notes: 'Face away from cable stack, extend smoothly forward.', isCustom: false, hidden: false },
  { id: 'close_grip_bench_press', name: 'Close-Grip Bench Press', category: 'Triceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Hands shoulder-width, keep elbows tucked close.', isCustom: false, hidden: false },
  { id: 'tricep_dip_machine', name: 'Tricep Dip Machine', category: 'Triceps', type: 'Machine', machineName: 'Seated Dip Machine', imageUrl: '', notes: 'Press handles straight down, avoid shrugging shoulders.', isCustom: false, hidden: false },
  { id: 'db_tricep_kickback', name: 'Dumbbell Tricep Kickback', category: 'Triceps', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Keep upper arm parallel to floor, squeeze lockout.', isCustom: false, hidden: false },
  { id: 'single_arm_cable_pushdown', name: 'Single-Arm Cable Pushdown', category: 'Triceps', type: 'Cable', machineName: 'High Cable Single Handle', imageUrl: '', notes: 'Isolate one arm at a time for balanced strength.', isCustom: false, hidden: false },

  // Forearms (8)
  { id: 'forearm_curls', name: 'Forearm Curls', category: 'Forearms', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Palms up resting on bench or knees.', isCustom: false, hidden: false },
  { id: 'reverse_forearm_curls', name: 'Reverse Forearm Curls', category: 'Forearms', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Palms down wrist extensions.', isCustom: false, hidden: false },
  { id: 'wrist_roller', name: 'Wrist Roller', category: 'Forearms', type: 'Free weight', machineName: 'Wrist Roller', imageUrl: '', notes: 'Roll weight slowly up and back down.', isCustom: false, hidden: false },
  { id: 'farmers_carry', name: 'Farmers Carry', category: 'Forearms', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Heavy dumbbells, tall posture.', isCustom: false, hidden: false },
  { id: 'behind_back_wrist_curl', name: 'Behind-the-Back Barbell Wrist Curl', category: 'Forearms', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Hold barbell behind glutes and curl wrists up.', isCustom: false, hidden: false },
  { id: 'db_wrist_curl', name: 'Dumbbell Wrist Curl', category: 'Forearms', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Rest forearm flat on bench, full wrist range of motion.', isCustom: false, hidden: false },
  { id: 'plate_pinch_hold', name: 'Plate Pinch Hold', category: 'Forearms', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Pinch weight plates between thumb and fingers for time.', isCustom: false, hidden: false },
  { id: 'dead_hang', name: 'Dead Hang', category: 'Forearms', type: 'Bodyweight', machineName: 'Pullup Bar', imageUrl: '', notes: 'Hang from pullup bar with full grip to build forearm endurance.', isCustom: false, hidden: false },

  // Shoulders (14)
  { id: 'shoulder_press_machine', name: 'Shoulder Press Machine', category: 'Shoulders', type: 'Machine', machineName: 'Seated Shoulder Press', imageUrl: '', notes: 'Keep lower back against pad.', isCustom: false, hidden: false },
  { id: 'db_shoulder_press', name: 'Dumbbell Shoulder Press', category: 'Shoulders', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Elbows slightly forward of torso.', isCustom: false, hidden: false },
  { id: 'lateral_raise', name: 'Lateral Raise', category: 'Shoulders', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Lead with elbows to shoulder height.', isCustom: false, hidden: false },
  { id: 'front_raise', name: 'Front Raise', category: 'Shoulders', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Raise smoothly to eye level.', isCustom: false, hidden: false },
  { id: 'rear_delt_fly', name: 'Rear Delt Fly', category: 'Shoulders', type: 'Machine', machineName: 'Reverse Pec Deck', imageUrl: '', notes: 'Sweep arms back without shrugging traps.', isCustom: false, hidden: false },
  { id: 'face_pull', name: 'Face Pull', category: 'Shoulders', type: 'Cable', machineName: 'High Cable Rope', imageUrl: '', notes: 'Pull rope toward forehead and externally rotate.', isCustom: false, hidden: false },
  { id: 'shrugs', name: 'Shrugs', category: 'Shoulders', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Pause briefly at top of shrug.', isCustom: false, hidden: false },
  { id: 'overhead_barbell_press', name: 'Overhead Barbell Press', category: 'Shoulders', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Brace core and press bar vertically overhead.', isCustom: false, hidden: false },
  { id: 'arnold_press', name: 'Arnold Press', category: 'Shoulders', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Rotate palms from facing you to forward as you press.', isCustom: false, hidden: false },
  { id: 'cable_lateral_raise', name: 'Cable Lateral Raise', category: 'Shoulders', type: 'Cable', machineName: 'Low Cable Single Handle', imageUrl: '', notes: 'Constant tension on side delts through bottom stretch.', isCustom: false, hidden: false },
  { id: 'machine_lateral_raise', name: 'Machine Lateral Raise', category: 'Shoulders', type: 'Machine', machineName: 'Seated Lateral Raise Machine', imageUrl: '', notes: 'Drive elbows up against pads to shoulder level.', isCustom: false, hidden: false },
  { id: 'upright_row', name: 'Upright Row', category: 'Shoulders', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Medium-wide grip, pull elbows up to chest height.', isCustom: false, hidden: false },
  { id: 'reverse_cable_fly', name: 'Reverse Cable Fly', category: 'Shoulders', type: 'Cable', machineName: 'Dual Cable Crossover', imageUrl: '', notes: 'Cross cables at shoulder height and sweep wide.', isCustom: false, hidden: false },
  { id: 'seated_barbell_ohp', name: 'Seated Barbell Shoulder Press', category: 'Shoulders', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Back supported upright, lower bar to upper chest.', isCustom: false, hidden: false },

  // Back (16)
  { id: 'lat_pulldown', name: 'Lat Pulldown', category: 'Back', type: 'Cable', machineName: 'Lat Pulldown Stack', imageUrl: '', notes: 'Pull bar to upper chest, depress shoulders.', isCustom: false, hidden: false },
  { id: 'seated_cable_row', name: 'Seated Cable Row', category: 'Back', type: 'Cable', machineName: 'Low Row Cable', imageUrl: '', notes: 'Drive elbows back toward hips.', isCustom: false, hidden: false },
  { id: 'pullups', name: 'Pullups', category: 'Back', type: 'Bodyweight', machineName: 'Pullup Bar', imageUrl: '', notes: 'Overhand grip wider than shoulders.', isCustom: false, hidden: false },
  { id: 'chin_ups', name: 'Chin Ups', category: 'Back', type: 'Bodyweight', machineName: 'Pullup Bar', imageUrl: '', notes: 'Underhand shoulder-width grip.', isCustom: false, hidden: false },
  { id: 'dumbbell_row', name: 'Dumbbell Row', category: 'Back', type: 'Free weight', machineName: '', imageUrl: '', notes: 'One-arm supported on bench.', isCustom: false, hidden: false },
  { id: 't_bar_row', name: 'T Bar Row', category: 'Back', type: 'Machine', machineName: 'Chest-Supported / Landmine T-Bar', imageUrl: '', notes: 'Neutral spine throughout.', isCustom: false, hidden: false },
  { id: 'back_extension', name: 'Back Extension', category: 'Back', type: 'Bodyweight', machineName: '45-Degree Hyperextension Bench', imageUrl: '', notes: 'Hinge at hips, squeeze glutes and lower back.', isCustom: false, hidden: false },
  { id: 'deadlift', name: 'Deadlift', category: 'Back', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Brace lats and push floor away.', isCustom: false, hidden: false },
  { id: 'barbell_bent_over_row', name: 'Barbell Bent-Over Row', category: 'Back', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Hinge torso 45 degrees and row bar to lower ribs.', isCustom: false, hidden: false },
  { id: 'chest_supported_machine_row', name: 'Chest-Supported Machine Row', category: 'Back', type: 'Machine', machineName: 'Chest-Supported Row Machine', imageUrl: '', notes: 'Keep chest glued to pad and squeeze shoulder blades.', isCustom: false, hidden: false },
  { id: 'seated_row_machine', name: 'Seated Row Machine', category: 'Back', type: 'Machine', machineName: 'Selectorized Seated Row', imageUrl: '', notes: 'Full forward stretch, pull handles smoothly to torso.', isCustom: false, hidden: false },
  { id: 'close_grip_lat_pulldown', name: 'Close-Grip Lat Pulldown', category: 'Back', type: 'Cable', machineName: 'Lat Pulldown V-Bar', imageUrl: '', notes: 'Neutral V-bar grip for lower lat stretch and drive.', isCustom: false, hidden: false },
  { id: 'straight_arm_pulldown', name: 'Straight-Arm Cable Pulldown', category: 'Back', type: 'Cable', machineName: 'High Cable Bar / Rope', imageUrl: '', notes: 'Keep arms straight and sweep bar down to thighs.', isCustom: false, hidden: false },
  { id: 'assisted_pullups', name: 'Assisted Pullups', category: 'Back', type: 'Machine', machineName: 'Assisted Pullup / Dip Machine', imageUrl: '', notes: 'Use counterweight pad for strict full-range pullups.', isCustom: false, hidden: false },
  { id: 'pendlay_row', name: 'Pendlay Row', category: 'Back', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Explosive barbell row from floor each rep with flat back.', isCustom: false, hidden: false },
  { id: 'rack_pulls', name: 'Rack Pulls', category: 'Back', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Pull barbell from knee-height pins for upper back and traps.', isCustom: false, hidden: false },

  // Legs (16)
  { id: 'squats', name: 'Squats', category: 'Legs', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Break at hips and knees together.', isCustom: false, hidden: false },
  { id: 'leg_press', name: 'Leg Press', category: 'Legs', type: 'Machine', machineName: '45-Degree Leg Press', imageUrl: '', notes: 'Do not lock knees out at top.', isCustom: false, hidden: false },
  { id: 'leg_extension', name: 'Leg Extension', category: 'Legs', type: 'Machine', machineName: 'Seated Leg Extension', imageUrl: '', notes: 'Control the lowering phase.', isCustom: false, hidden: false },
  { id: 'leg_curl', name: 'Leg Curl', category: 'Legs', type: 'Machine', machineName: 'Seated / Lying Leg Curl', imageUrl: '', notes: 'Keep hips pressed into pad.', isCustom: false, hidden: false },
  { id: 'lunges', name: 'Lunges', category: 'Legs', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Walking or stationary split lunges.', isCustom: false, hidden: false },
  { id: 'romanian_deadlift', name: 'Romanian Deadlift', category: 'Legs', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Push hips back, feel hamstring stretch.', isCustom: false, hidden: false },
  { id: 'calf_raises', name: 'Calf Raises', category: 'Legs', type: 'Machine', machineName: 'Standing / Seated Calf Raise', imageUrl: '', notes: 'Full stretch at bottom, pause at top.', isCustom: false, hidden: false },
  { id: 'hack_squat', name: 'Hack Squat', category: 'Legs', type: 'Machine', machineName: 'Hack Squat Sled', imageUrl: '', notes: 'Feet low-to-mid sled for quad focus.', isCustom: false, hidden: false },
  { id: 'bulgarian_split_squat', name: 'Bulgarian Split Squat', category: 'Legs', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Rear foot elevated on bench, drop back knee cleanly.', isCustom: false, hidden: false },
  { id: 'goblet_squat', name: 'Goblet Squat', category: 'Legs', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Hold dumbbell at chest height, upright torso.', isCustom: false, hidden: false },
  { id: 'barbell_hip_thrust', name: 'Barbell Hip Thrust', category: 'Legs', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Upper back on bench, squeeze glutes hard at lockout.', isCustom: false, hidden: false },
  { id: 'sumo_deadlift', name: 'Sumo Deadlift', category: 'Legs', type: 'Free weight', machineName: '', imageUrl: '', notes: 'Wide stance with toes turned out, chest tall.', isCustom: false, hidden: false },
  { id: 'seated_calf_raise', name: 'Seated Calf Raise', category: 'Legs', type: 'Machine', machineName: 'Seated Calf Raise Machine', imageUrl: '', notes: 'Bent-knee emphasis on soleus, pause at bottom stretch.', isCustom: false, hidden: false },
  { id: 'standing_calf_raise', name: 'Standing Calf Raise', category: 'Legs', type: 'Machine', machineName: 'Standing Calf Raise Machine', imageUrl: '', notes: 'Straight legs, drive high onto balls of feet.', isCustom: false, hidden: false },
  { id: 'hip_abductor_machine', name: 'Hip Abductor Machine', category: 'Legs', type: 'Machine', machineName: 'Seated Hip Abductor', imageUrl: '', notes: 'Push knees outward smoothly for outer glutes.', isCustom: false, hidden: false },
  { id: 'hip_adductor_machine', name: 'Hip Adductor Machine', category: 'Legs', type: 'Machine', machineName: 'Seated Hip Adductor', imageUrl: '', notes: 'Squeeze pads inward smoothly for inner thighs.', isCustom: false, hidden: false },

  // Core (10)
  { id: 'plank', name: 'Plank', category: 'Core', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Keep body in a straight line from head to heels.', isCustom: false, hidden: false },
  { id: 'crunches', name: 'Crunches', category: 'Core', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Curl ribcage toward pelvis.', isCustom: false, hidden: false },
  { id: 'leg_raises', name: 'Leg Raises', category: 'Core', type: 'Bodyweight', machineName: 'Captain Chair / Mat', imageUrl: '', notes: 'Control lowering without arching lower back.', isCustom: false, hidden: false },
  { id: 'russian_twists', name: 'Russian Twists', category: 'Core', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Rotate torso slowly side to side.', isCustom: false, hidden: false },
  { id: 'cable_crunch', name: 'Cable Crunch', category: 'Core', type: 'Cable', machineName: 'High Cable Rope', imageUrl: '', notes: 'Kneel and flex spine downward.', isCustom: false, hidden: false },
  { id: 'hanging_leg_raises', name: 'Hanging Leg Raises', category: 'Core', type: 'Bodyweight', machineName: 'Pullup Bar', imageUrl: '', notes: 'Curl pelvis upward without swinging momentum.', isCustom: false, hidden: false },
  { id: 'ab_wheel_rollout', name: 'Ab Wheel Rollout', category: 'Core', type: 'Bodyweight', machineName: 'Ab Wheel', imageUrl: '', notes: 'Brace abs tightly so lower back stays neutral.', isCustom: false, hidden: false },
  { id: 'mountain_climbers', name: 'Mountain Climbers', category: 'Core', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'High plank position, drive knees briskly to chest.', isCustom: false, hidden: false },
  { id: 'side_plank', name: 'Side Plank', category: 'Core', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Keep hips lifted in a straight line for obliques.', isCustom: false, hidden: false },
  { id: 'bicycle_crunches', name: 'Bicycle Crunches', category: 'Core', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Controlled elbow-to-opposite-knee twist.', isCustom: false, hidden: false },

  // Cardio (7)
  { id: 'treadmill', name: 'Treadmill', category: 'Cardio', type: 'Machine', machineName: 'Treadmill', imageUrl: '', notes: 'Log minutes as reps.', isCustom: false, hidden: false },
  { id: 'cycling', name: 'Cycling', category: 'Cardio', type: 'Machine', machineName: 'Stationary Bike', imageUrl: '', notes: 'Log minutes as reps.', isCustom: false, hidden: false },
  { id: 'skipping', name: 'Skipping', category: 'Cardio', type: 'Bodyweight', machineName: '', imageUrl: '', notes: 'Jump rope.', isCustom: false, hidden: false },
  { id: 'stair_climber', name: 'Stair Climber', category: 'Cardio', type: 'Machine', machineName: 'StairMaster / Climber', imageUrl: '', notes: 'Log minutes as reps.', isCustom: false, hidden: false },
  { id: 'elliptical', name: 'Elliptical', category: 'Cardio', type: 'Machine', machineName: 'Elliptical Trainer', imageUrl: '', notes: 'Low-impact steady cardio; log minutes as reps.', isCustom: false, hidden: false },
  { id: 'rowing_machine', name: 'Rowing Machine', category: 'Cardio', type: 'Machine', machineName: 'Concept2 / Indoor Rower', imageUrl: '', notes: 'Drive with legs first, then pull handle to ribs.', isCustom: false, hidden: false },
  { id: 'incline_treadmill_walk', name: 'Incline Treadmill Walk', category: 'Cardio', type: 'Machine', machineName: 'Treadmill', imageUrl: '', notes: 'Steep incline steady walk; log minutes as reps.', isCustom: false, hidden: false },
];

export const DEFAULT_TEMPLATES: Omit<DayTemplate, 'uid'>[] = [
  {
    id: 'mon',
    label: 'Chest, Biceps, Triceps, Forearms',
    isRest: false,
    exerciseIds: [
      'incline_db_press',
      'incline_chest_press',
      'pec_dec',
      'dumbbell_curl',
      'hammer_curl',
      'tricep_pushdown',
      'overhead_db_ext',
      'forearm_curls',
    ],
  },
  {
    id: 'tue',
    label: 'Shoulders, Back',
    isRest: false,
    exerciseIds: [
      'db_shoulder_press',
      'lateral_raise',
      'rear_delt_fly',
      'face_pull',
      'lat_pulldown',
      'seated_cable_row',
      'dumbbell_row',
    ],
  },
  {
    id: 'wed',
    label: 'Legs, Core',
    isRest: false,
    exerciseIds: [
      'squats',
      'leg_press',
      'leg_extension',
      'leg_curl',
      'calf_raises',
      'leg_raises',
      'cable_crunch',
    ],
  },
  {
    id: 'thu',
    label: 'Chest, Biceps, Triceps, Forearms',
    isRest: false,
    exerciseIds: [
      'flat_db_press',
      'cable_crossover',
      'pushups',
      'barbell_curl',
      'preacher_curl',
      'skull_crushers',
      'dips',
      'reverse_forearm_curls',
    ],
  },
  {
    id: 'fri',
    label: 'Shoulders, Back',
    isRest: false,
    exerciseIds: [
      'shoulder_press_machine',
      'lateral_raise',
      'shrugs',
      'pullups',
      't_bar_row',
      'back_extension',
    ],
  },
  {
    id: 'sat',
    label: 'Legs, Core',
    isRest: false,
    exerciseIds: [
      'hack_squat',
      'romanian_deadlift',
      'lunges',
      'leg_curl',
      'calf_raises',
      'plank',
      'crunches',
    ],
  },
  {
    id: 'sun',
    label: 'Rest',
    isRest: true,
    exerciseIds: [],
  },
];

export const DEFAULT_BOTTLES: Omit<BottlePreset, 'uid'>[] = [
  { id: 'glass_250', name: 'Glass', ml: 250 },
  { id: 'bottle_500', name: 'Bottle', ml: 500 },
  { id: 'big_bottle_1000', name: 'Big bottle', ml: 1000 },
];
