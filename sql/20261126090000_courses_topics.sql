-- OPTIQ admin, part 2: courses and topics (the notes shown inside the app).
-- Run once in the Supabase SQL Editor, after the first admin file. Safe to run again.

-- =====================================================================
-- 1. Courses
-- =====================================================================
create table if not exists public.courses (
  code       text primary key check (code ~ '^[A-Z]{2,6} [0-9]{2,4}[A-Z]?$'),
  title      text not null check (char_length(title) between 1 and 160),
  grp        text not null default 'General Studies' check (char_length(grp) between 1 and 60),
  level      int  not null check (level in (100, 200, 300, 400, 500, 600)),
  semester   int  check (semester in (1, 2)),
  verified   boolean not null default true,
  published  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.courses enable row level security;

drop policy if exists "courses: read" on public.courses;
create policy "courses: read" on public.courses for select to authenticated
  using (published or (select public.is_admin()));
drop policy if exists "courses: admins insert" on public.courses;
create policy "courses: admins insert" on public.courses for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists "courses: admins update" on public.courses;
create policy "courses: admins update" on public.courses for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "courses: admins delete" on public.courses;
create policy "courses: admins delete" on public.courses for delete to authenticated
  using ((select public.is_admin()));

-- =====================================================================
-- 2. Topics (one page of notes each)
-- =====================================================================
create table if not exists public.topics (
  id          uuid primary key default gen_random_uuid(),
  course_code text not null references public.courses (code) on update cascade on delete cascade,
  position    int  not null default 0,
  title       text not null check (char_length(title) between 1 and 200),
  body        text not null default '' check (char_length(body) <= 200000),
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists topics_course_pos_idx on public.topics (course_code, position);
alter table public.topics enable row level security;

drop policy if exists "topics: read" on public.topics;
create policy "topics: read" on public.topics for select to authenticated
  using (
    (published and exists (select 1 from public.courses c where c.code = course_code and c.published))
    or (select public.is_admin())
  );
drop policy if exists "topics: admins insert" on public.topics;
create policy "topics: admins insert" on public.topics for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists "topics: admins update" on public.topics;
create policy "topics: admins update" on public.topics for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "topics: admins delete" on public.topics;
create policy "topics: admins delete" on public.topics for delete to authenticated
  using ((select public.is_admin()));

-- keep updated_at honest
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists courses_touch on public.courses;
create trigger courses_touch before update on public.courses for each row execute function public.touch_updated_at();
drop trigger if exists topics_touch on public.topics;
create trigger topics_touch before update on public.topics for each row execute function public.touch_updated_at();

-- Put topics in the order given (used by the Move up / Move down buttons).
create or replace function public.admin_reorder_topics(p_course text, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.topics t
     set position = o.ord
    from unnest(p_ids) with ordinality as o(id, ord)
   where t.id = o.id and t.course_code = p_course;
end $$;
revoke all on function public.admin_reorder_topics(text, uuid[]) from public, anon;
grant execute on function public.admin_reorder_topics(text, uuid[]) to authenticated;

-- Table access for the API (newer Supabase projects do not grant this automatically).
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.courses to authenticated;
grant select, insert, update, delete on public.topics to authenticated;
revoke all on public.courses from anon;
revoke all on public.topics from anon;

-- =====================================================================
-- 3. Starting content: the courses already in the app
-- =====================================================================
insert into public.courses (code, title, grp, level, semester, verified, published) values
  ('MTH 101', 'Elementary Mathematics I', 'Mathematics', 100, null, false, true),
  ('MTH 102', 'Elementary Mathematics II', 'Mathematics', 100, null, false, true),
  ('MTH 103', 'Mathematics 103', 'Mathematics', 100, null, false, true),
  ('MTH 104', 'Mathematics 104', 'Mathematics', 100, null, false, true),
  ('PHY 101', 'General Physics I', 'Physics', 100, null, false, true),
  ('PHY 102', 'General Physics II', 'Physics', 100, null, false, true),
  ('PHY 103', 'Physics 103', 'Physics', 100, null, false, true),
  ('PHY 104', 'Physics 104', 'Physics', 100, null, false, true),
  ('PHY 107', 'General Physics Practical I', 'Physics', 100, null, false, true),
  ('PHY 109', 'Practical Physics', 'Physics', 100, 1, true, true),
  ('PHY 111', 'Mechanics, Thermal Physics and Properties of Matter', 'Physics', 100, 1, true, true),
  ('PHY 113', 'Vibrations, Waves and Optics', 'Physics', 100, 1, true, true),
  ('PHY 124', 'Electromagnetism and Modern Physics', 'Physics', 100, 2, true, true),
  ('CHM 101', 'General Chemistry I', 'Chemistry', 100, null, false, true),
  ('CHM 102', 'General Chemistry II', 'Chemistry', 100, null, false, true),
  ('CHM 103', 'Chemistry 103', 'Chemistry', 100, null, false, true),
  ('CHM 104', 'Chemistry 104', 'Chemistry', 100, null, false, true),
  ('CHM 107', 'General Chemistry Practical I', 'Chemistry', 100, null, false, true),
  ('CHM 111', 'General Chemistry I', 'Chemistry', 100, 1, true, true),
  ('CHM 113', 'Organic Chemistry I', 'Chemistry', 100, 1, true, true),
  ('CHM 122', 'General Chemistry II', 'Chemistry', 100, 2, true, true),
  ('CHM 124', 'Organic Chemistry II', 'Chemistry', 100, 2, true, true),
  ('BIO 101', 'General Biology I', 'Biology', 100, null, false, true),
  ('BIO 102', 'General Biology II', 'Biology', 100, null, false, true),
  ('BIO 103', 'Biology 103', 'Biology', 100, null, false, true),
  ('BIO 104', 'Biology 104', 'Biology', 100, null, false, true),
  ('BIO 107', 'General Biology Practical I', 'Biology', 100, null, false, true),
  ('BOT 111', 'Diversity of Plants', 'Biology', 100, 1, true, true),
  ('BOT 122', 'Plant Form and Function', 'Biology', 100, 2, true, true),
  ('ZOO 101', 'The Mammalian Body', 'Zoology', 100, null, false, true),
  ('ZOO 102', 'Animal Diversity', 'Zoology', 100, null, false, true),
  ('ZOO 103', 'Zoology 103', 'Zoology', 100, null, false, true),
  ('ZOO 104', 'Zoology 104', 'Zoology', 100, null, false, true),
  ('ZOO 107', 'Zoology Practical', 'Zoology', 100, null, false, true),
  ('ZOO 111', 'Introductory Zoology', 'Zoology', 100, 1, true, true),
  ('ZOO 122', 'Functional Zoology', 'Zoology', 100, 2, true, true),
  ('GST 111', 'Communication in English', 'General Studies', 100, 1, true, true),
  ('GST 112', 'Nigerian Peoples and Culture', 'General Studies', 100, 1, true, true),
  ('GST 121', 'Peace Studies and Conflict Resolution', 'General Studies', 100, 2, true, true),
  ('GST 122', 'Nigerian Peoples and Culture', 'General Studies', 100, 2, true, true),
  ('GST 123', 'History and Philosophy of Science and Technology', 'General Studies', 100, 2, true, true),
  ('CSC 110', 'Introduction to Computing', 'Computing', 100, 1, true, true)
on conflict (code) do nothing;

-- =====================================================================
-- 4. Starting content: your PHY 101, PHY 104 and PHY 107 notes, one topic per chapter
--    (ids are fixed, so running this file again never duplicates them)
-- =====================================================================
-- PHY 101
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|1')::uuid, 'PHY 101', 1, 'What is Physics? Physical Quantities, Units, Measurement & Vectors', $nt$## 1.1 What is Physics, Really?

Physics is the study of matter, energy, and how they interact. It asks the simplest but deepest questions: Why does an apple fall? Why does light bend in water? Why does the eye see? Every other science - chemistry, biology, optometry - stands on physics. In optometry, physics tells you why a lens bends light, why the cornea is the most powerful lens in the eye, why light of different colours focuses differently, and why instruments like the slit lamp, ophthalmoscope and OCT work.

Physics is divided into branches. **Mechanics** studies motion and forces. **Optics** studies light. **Thermodynamics** studies heat. **Electricity and Magnetism** studies charges and currents. **Modern Physics** studies atoms, photons and lasers. In PHY 101 you will meet mechanics, fluids, heat, waves and optics. In PHY 104 and later courses you will go deeper into optics and modern physics.

## 1.2 Physical Quantities

A **physical quantity** is anything you can measure with a number and a unit. Length is 2 metres, mass is 5 kilograms, time is 10 seconds. Without a unit, a number in physics is meaningless. Saying 'the lens is 2' means nothing. Saying 'the lens power is +2.00 dioptres' means everything.

There are two kinds of quantities:

### Fundamental / Base Quantities

These cannot be broken down further. The SI system has seven: length (metre, m), mass (kilogram, kg), time (second, s), electric current (ampere, A), temperature (kelvin, K), amount of substance (mole, mol), luminous intensity (candela, cd). Everything else is built from these.

### Derived Quantities

These are combinations of base quantities. Speed = length / time, so unit is m/s. Force = mass x acceleration, so unit is kg m/s2, which we call Newton (N). Pressure = force / area, unit is N/m2, called Pascal (Pa). Energy = force x distance, unit is Joule (J). When you forget a unit, derive it from the formula - this is a powerful exam trick.

| Quantity | Formula | SI Unit | Other Name |
| --- | --- | --- | --- |
| Length | - | m | - |
| Mass | - | kg | - |
| Time | - | s | - |
| Speed / Velocity | distance / time | m/s | - |
| Acceleration | change in velocity / time | m/s2 | - |
| Force | mass x acceleration | kg m/s2 | Newton (N) |
| Work / Energy | force x distance | kg m2/s2 | Joule (J) |
| Power | work / time | J/s | Watt (W) |
| Pressure | force / area | N/m2 | Pascal (Pa) |
| Frequency | 1 / period | 1/s | Hertz (Hz) |

## 1.3 Prefixes and Conversions - Where Students Lose Marks

In optometry you will constantly convert between metres, centimetres, millimetres and nanometres. A lens focal length might be given as 25 cm, but the formula P = 1/f needs f in metres. If you forget to convert, your answer will be 100 times wrong. Memorise these:

| Prefix | Symbol | Value | Example |
| --- | --- | --- | --- |
| milli | m | 10^-3 = 0.001 | 1 mm = 0.001 m |
| centi | c | 10^-2 = 0.01 | 1 cm = 0.01 m |
| deci | d | 10^-1 = 0.1 | 1 dm = 0.1 m |
| kilo | k | 10^3 = 1000 | 1 km = 1000 m |
| mega | M | 10^6 | 1 MHz = 1,000,000 Hz |
| micro | micro | 10^-6 | 1 micrometre = 10^-6 m |
| nano | n | 10^-9 | 1 nm = 10^-9 m |

**Worked conversion:** 600 nm (wavelength of orange light) = 600 x 10^-9 m = 6.0 x 10^-7 m. 15 mmHg (IOP) = 15 x 133.3 Pa = 1999.5 Pa. 2.5 cm = 0.025 m. Always write the conversion step in your exam - it earns method marks even if the final number is wrong.

## 1.4 Scalars and Vectors - The Most Important Distinction in Mechanics

A **scalar** has magnitude only. It does not matter which direction it points. Examples: distance (10 m), speed (20 m/s), mass (5 kg), time (3 s), temperature (37 C), energy (100 J), pressure (15 mmHg). You can add scalars normally: 5 kg + 3 kg = 8 kg.

A **vector** has magnitude AND direction. Examples: displacement (10 m to the east), velocity (20 m/s upwards), acceleration (10 m/s2 downwards), force (50 N to the right), weight (always downwards). You cannot add vectors like ordinary numbers because direction matters. Walking 3 m east then 4 m north does not put you 7 m from start - it puts you 5 m away (Pythagoras). This is why we use arrows and components for vectors.

### Adding Vectors

If two vectors are in the same line, add or subtract: 10 N right + 5 N right = 15 N right. 10 N right - 5 N left = 5 N right. If they are at right angles, use Pythagoras: Resultant R = sqrt(x^2 + y^2). Direction theta = tan^-1(y/x). If they are at any angle, resolve into horizontal and vertical components: Fx = F cos theta, Fy = F sin theta, then add components separately.

**Example:** A force of 50 N acts at 30 degrees to horizontal. Horizontal component = 50 cos 30 = 50 x 0.866 = 43.3 N. Vertical component = 50 sin 30 = 50 x 0.5 = 25 N. This is exactly how we analyse a force pushing a box on a slope, or the force of an extraocular muscle pulling the eye at an angle.

## 1.5 Measurement, Accuracy, Precision and Errors

No measurement is perfect. Every instrument has a limit. A metre rule measures to 0.1 cm, a vernier caliper to 0.01 cm, a micrometer to 0.01 mm. Always record to the precision of your instrument - not more, not less. Writing 12.345 cm from a metre rule is wrong because the rule cannot measure that precisely.

**Accuracy** means how close you are to the true value. **Precision** means how close repeated measurements are to each other. You can be precise but inaccurate (all shots cluster far from target), or accurate but imprecise (shots scattered around target). Good physics needs both.

**Systematic errors** are consistent - zero error, faulty calibration, parallax. They push all readings the same way and can be corrected. **Random errors** vary - reaction time, vibration, temperature changes. They are reduced by repeating and averaging. **Parallax error** happens when you read a scale from an angle. Always put your eye directly in line with the pointer or meniscus.

**Percentage error:** (Absolute error / True value) x 100%. Example: You measure g = 9.50, true = 9.81. Error = 0.31, % error = 3.16%. In exams, always calculate % error if asked - it shows you understand reliability.

| Optometry Link - Chapter 1: Every clinical measurement is a physics measurement. Visual acuity (6/6), IOP (15 mmHg), lens power (+2.00 D), pupil size (4 mm), axial length (24 mm) - all have units, instruments, and errors. A 0.25 D error in prescription is small but a patient will notice it. Learning to measure carefully in PHY 101 is learning to be a safe optometrist. |
| --- |
| Quick Check 1: 1) Is energy scalar or vector? 2) Convert 40 cm to metres. 3) A force of 100 N acts at 60 deg to horizontal. Find its horizontal component. 4) Define accuracy and precision in your own words. |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|2')::uuid, 'PHY 101', 2, 'Motion - Kinematics in Full Detail', $nt$## 2.1 Distance, Displacement, Speed, Velocity

Imagine you walk from your hostel to the lecture hall 200 m east, then back 50 m west to buy water. **Distance** = total path = 250 m. **Displacement** = change in position = 150 m east. Distance is scalar, displacement is vector. Many students confuse them and lose marks.

**Speed** = distance / time. It tells you how fast, not where. **Velocity** = displacement / time. It tells you how fast AND in which direction. If you drive 60 km/h north then 60 km/h south, your speed is 60 km/h both ways, but your velocity changes sign because direction reverses. Average speed = total distance / total time. Average velocity = total displacement / total time. They are only equal if you travel in a straight line without turning back.

**Example:** A car travels 100 m in 5 s, then 50 m in 5 s in same direction. Total distance = 150 m, total time = 10 s, average speed = 15 m/s. Displacement = 150 m, average velocity = 15 m/s. If it had returned, displacement would be smaller.

## 2.2 Acceleration - The Rate of Change of Velocity

Acceleration is not just 'going faster'. It is any change in velocity - speeding up, slowing down (deceleration), or changing direction. A car going round a roundabout at constant speed is accelerating because its direction changes. Formula: a = (v - u) / t, where u = initial velocity, v = final velocity, t = time. Unit: m/s2. If v > u, a is positive (speeding up). If v < u, a is negative (slowing down).

**Example:** A bus accelerates from 10 m/s to 30 m/s in 5 s. a = (30-10)/5 = 4 m/s2. A car brakes from 20 m/s to 0 in 4 s. a = (0-20)/4 = -5 m/s2. The negative sign means deceleration - always keep the sign, it is part of the answer.

## 2.3 Graphs of Motion - What Examiners Love

Graphs tell the story of motion at a glance. **Distance-time graph:** Slope = speed. Horizontal line = at rest. Straight sloping line = uniform speed. Curved line = accelerating. Steeper = faster. **Velocity-time graph:** Slope = acceleration. Area under graph = distance/displacement. Horizontal line = constant velocity (zero acceleration). Line going up = acceleration, going down = deceleration. Line below zero = moving backwards.

Practice sketching: A ball thrown up: velocity starts high positive, decreases to zero at top, then becomes negative as it falls. Acceleration is constant -10 m/s2 throughout, even at the top where velocity is zero. This is a classic exam trap - at the highest point, velocity is zero but acceleration is NOT zero, it is still g downwards.

## 2.4 Equations of Motion - Derivation and Meaning

For motion with uniform acceleration, we have three equations. You must know them, but also understand where they come from, not just memorise.

**1) v = u + at | 2) s = ut + (1/2) a t^2 | 3) v^2 = u^2 + 2 a s**

**Derivation in words:** Equation 1 comes directly from definition a = (v-u)/t, rearranged. Equation 2 comes from average velocity: s = average velocity x time, average velocity = (u+v)/2, substitute v from equation 1 to get s = ut + 1/2 at^2. Equation 3 comes from eliminating t between 1 and 2. In exams, choose the equation that has the unknown you want and does NOT have the quantity you were not given. If you are not given time t, use equation 3. If you are not given s, use equation 1. If you are not given v, use equation 2.

## 2.5 Free Fall and Gravity

Near Earth, all objects fall with acceleration g = 9.81 m/s2, approx 10 m/s2 in school calculations, regardless of mass (if air resistance is ignored). A feather and a hammer fall together on the Moon where there is no air. On Earth, air resistance makes feather fall slower, but in a vacuum they fall together. For upward motion, use a = -g. For downward, a = +g. Always define your sign convention at the start and stick to it.

> **Worked Example - Full Solution:** A ball is thrown vertically up with 30 m/s. Find max height and time to reach it. Given: u=30, v=0 at top, a=-10. Using v = u + at: 0 = 30 -10t, t = 3 s. Using v^2 = u^2 + 2as: 0 = 900 + 2(-10)s, 20s = 900, s = 45 m. Total time to return to ground = 6 s (twice time up). Velocity on return = -30 m/s (same speed, opposite direction).

## 2.6 Projectile Motion - Two Motions in One

A projectile (ball thrown, water from hose, light ray is not a projectile but similar idea) has horizontal motion with constant velocity (no acceleration) and vertical motion with acceleration g. They are independent. Time of flight depends only on vertical motion. Range depends on both. Maximum range is at 45 degrees. This is why a footballer kicks at about 45 degrees for longest kick. In the eye, we do not have projectiles, but the idea of resolving motion into components is used everywhere in optics.

| Common Mistakes in Motion: 1) Confusing distance and displacement. 2) Forgetting units. 3) Using g = +10 for upward motion. 4) Thinking acceleration is zero at highest point. 5) Using wrong equation - always list u, v, a, s, t first, then choose. |
| --- |
| Quick Check 2: A car accelerates from rest to 20 m/s in 4 s. Find acceleration and distance. A stone is dropped from a height of 45 m. How long to hit ground? (g=10) |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|3')::uuid, 'PHY 101', 3, 'Forces, Newton''s Laws, Momentum & Circular Motion', $nt$## 3.1 What is Force?

Force is a push or pull that can change the motion, shape or direction of a body. Unit: Newton (N). One Newton is the force needed to accelerate 1 kg by 1 m/s2. Forces are vectors - direction matters. Forces we meet: weight (gravity), normal reaction (surface pushing back), friction, tension (rope), applied push/pull, upthrust (buoyancy), electrostatic and magnetic forces.

**Weight vs Mass:** Mass is amount of matter, constant everywhere, measured in kg with a balance. Weight is force of gravity on mass, W = mg, measured in Newtons with a spring balance. Mass on Moon is same as Earth, weight is 1/6 because g is smaller. In optometry, weight matters for frames - heavy glass lenses feel heavier on nose because weight = mg.

## 3.2 Newton's Three Laws - Explained Like a Story

**First Law - Inertia:** A body stays at rest or in uniform motion unless a net external force acts. This is inertia - resistance to change. A book stays on table until you push it. A car keeps moving after engine off until friction stops it. A patient on a chair stays until pushed. Inertia is proportional to mass - heavier objects are harder to start or stop. Seatbelts exist because your body wants to keep moving when car stops suddenly - that is inertia.

**Second Law - F = ma:** The acceleration of a body is directly proportional to net force and inversely proportional to mass. Double the force, double acceleration. Double the mass, halve acceleration. This is the most used law in physics. Example: Push a 10 kg trolley with 50 N, a = 50/10 = 5 m/s2. Push same trolley with 100 N, a = 10 m/s2. Push 20 kg trolley with 50 N, a = 2.5 m/s2.

**Third Law - Action and Reaction:** Every action has equal and opposite reaction, acting on different bodies. You push wall, wall pushes you. Rocket pushes gas down, gas pushes rocket up. When you walk, you push ground backward, ground pushes you forward. Action and reaction never cancel because they act on different objects - a common exam trap.

## 3.3 Friction

Friction opposes motion between surfaces in contact. It is why you can walk without slipping, why cars can brake, why a pencil writes. Without friction, you would slide everywhere. But friction also wastes energy as heat and wears surfaces. Types: static friction (prevents starting), kinetic friction (opposes moving), rolling friction (less than sliding). Friction depends on nature of surfaces and normal force, not area. Smooth, lubricated surfaces have less friction. In the eye, tears act as lubricant to reduce friction between eyelid and cornea during blinking - without tears, blinking would be painful (dry eye).

## 3.4 Momentum and Conservation

**Momentum** p = mv. Unit: kg m/s. It is mass in motion - a lorry at 10 m/s has more momentum than a bicycle at 10 m/s because it is heavier. **Impulse** = change in momentum = F x t. This explains why airbags work - they increase time of collision, so force is smaller for same change in momentum. **Conservation of Momentum:** In a closed system with no external force, total momentum before collision = total momentum after. This is used in car crash analysis and in rocket propulsion.

**Example:** A 2 kg ball moving at 4 m/s collides with stationary 1 kg ball and they stick together. Total momentum before = 2x4 + 0 = 8. After, total mass = 3 kg, velocity = 8/3 = 2.67 m/s.

## 3.5 Circular Motion

When a body moves in a circle at constant speed, it is accelerating towards the centre. This is **centripetal acceleration** a = v^2 / r, and centripetal force F = mv^2 / r. Without this inward force, the body would fly off in a straight line (inertia). Examples: Moon orbiting Earth (gravity provides centripetal), car round roundabout (friction), clothes in spin dryer, eye moving in its socket (muscles provide centripetal). Centrifugal force is not a real force - it is the feeling of being pushed outwards due to inertia.

| Optometry Link - Chapter 3: Extraocular muscles exert forces to rotate the eyeball. The eye is a sphere rotating in its socket - circular motion. The ciliary muscle exerts force to change lens shape. Understanding forces helps you understand eye movements, accommodation, and why a heavy frame slips down the nose (weight > friction). |
| --- |
| Quick Check 3: State Newton's three laws in your own words with one optometry example each. A 5 kg object is pushed with 20 N. Find acceleration. Why does a car need seatbelts? Use inertia. |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|4')::uuid, 'PHY 101', 4, 'Work, Energy, Power & Conservation', $nt$## 4.1 Work - When is Work Actually Done?

In everyday language, 'work' means any effort - studying, thinking, holding a heavy box. In physics, work is very specific: **Work is done only when a force causes displacement in the direction of the force.** If you hold a heavy box still, you feel tired, but physics says work = 0 because displacement = 0. If you push a wall and it does not move, work = 0. If you carry a box horizontally, gravity does no work because displacement is perpendicular to gravity.

**Work Done: W = F x d x cos(theta) | If F parallel to d: W = F d**

Theta is angle between force and displacement. If theta = 0 (parallel), cos 0 = 1, W = Fd (maximum). If theta = 90 degrees (perpendicular), cos 90 = 0, W = 0. If you push a box with 100 N at 60 degrees to horizontal for 20 m, W = 100 x 20 x cos 60 = 100 x 20 x 0.5 = 1000 J. Only the horizontal component does work.

## 4.2 Energy - The Ability to Do Work

Energy is stored work. It exists in many forms: kinetic (motion), potential (position), chemical (food, battery), heat, light, sound, electrical, elastic (stretched spring), nuclear. Unit: Joule (J). One Joule is work done when 1 N moves 1 m.

### Kinetic Energy

**KE = (1/2) m v^2**

Double mass, double KE. Double speed, quadruple KE - because v is squared. That is why a car at 100 km/h is four times more dangerous than at 50 km/h, not twice. A 2 kg ball at 4 m/s has KE = 0.5 x 2 x 16 = 16 J.

### Potential Energy

**Gravitational PE: PE = m g h | Elastic PE: PE = (1/2) k e^2**

PE depends on height. A 2 kg book on a 5 m shelf has PE = 2 x 10 x 5 = 100 J. If it falls, PE converts to KE. At ground, PE = 0, KE = 100 J, speed = sqrt(2gh) = sqrt(100) = 10 m/s. This conversion is the heart of physics.

## 4.3 Conservation of Energy

**Energy cannot be created or destroyed, only changed from one form to another. Total energy in a closed system remains constant.** A pendulum: at highest point, KE = 0, PE = maximum. At lowest point, PE = 0, KE = maximum. In between, sum is constant (ignoring friction). A torch: chemical -> electrical -> light + heat. The eye: light -> chemical (in retina) -> electrical (in nerve) -> brain interprets as image. In real life, some energy is always lost as heat due to friction, so machines are never 100% efficient.

## 4.4 Power and Efficiency

**Power: P = Work / Time = Energy / Time Unit: Watt (W) 1 W = 1 J/s**

Power is how fast work is done. Two students lift same box to same height (same work), but one does it in 2 s, other in 5 s - first is more powerful. A 100 W bulb uses 100 J every second. Energy used in 1 hour = 100 x 3600 = 360,000 J.

**Efficiency = (Useful Output / Total Input) x 100%**

No machine is 100% efficient. A bulb is about 10% efficient - most energy becomes heat, not light. LED is more efficient. In the eye, photoreceptors are remarkably efficient at converting light to signals.

| Optometry Link - Chapter 4: Accommodation requires work by ciliary muscle. The muscle does work to change lens shape, converting chemical energy (from food) to mechanical work. When you read for long hours, the muscle gets tired - that is why near work causes eye strain. Power of a lens is not the same as power in mechanics - lens power is in dioptres, mechanical power is in watts. Do not confuse them in exams. |
| --- |
| Quick Check 4: A 3 kg object is lifted to 4 m. Find PE. It is dropped. Find speed just before hitting ground. Why is holding a box still not work in physics? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|5')::uuid, 'PHY 101', 5, 'Elasticity, Pressure, Fluids & Buoyancy', $nt$## 5.1 Elasticity and Hooke's Law

Elastic materials return to original shape after force is removed - rubber band, spring, cornea. Plastic materials stay deformed - chewing gum, clay. **Hooke's Law:** Within elastic limit, extension is proportional to force. F = k e, where k = spring constant (stiffness), e = extension. Stiffer spring = larger k, smaller extension for same force. Beyond elastic limit, Hooke's law fails and material may break.

**Stress** = Force / Area. **Strain** = Extension / Original Length (no unit). **Young's Modulus** E = Stress / Strain = FL / (A e). It measures stiffness of material. Steel has high E (very stiff), rubber has low E (very stretchy). Cornea has its own Young's modulus - if it is too weak, it bulges (keratoconus).

## 5.2 Pressure - Force Spread Over Area

**Pressure: P = F / A Unit: Pascal (Pa) = N/m^2**

Same force on smaller area gives larger pressure. That is why a sharp needle pierces skin but a blunt finger does not, why a woman in high heels damages floor more than a man in flat shoes, why a knife cuts better when sharp. A 50 kg person standing on one heel (area 1 cm2) exerts enormous pressure. Lying down spreads force over large area, pressure is low - that is why fakirs can lie on bed of nails.

## 5.3 Pressure in Fluids

Fluids (liquids and gases) exert pressure in all directions. Pressure in a fluid at depth h: P = rho g h, where rho = density, g = gravity. Deeper = higher pressure. That is why deep sea divers need strong suits, why dam walls are thicker at bottom. Pressure does not depend on shape of container, only depth and density - this is a classic exam question.

**Pascal's Principle:** Pressure applied to a fluid is transmitted equally in all directions. This is how hydraulic brakes and hydraulic lifts work - small force on small piston creates large force on large piston. **Archimedes' Principle:** A body immersed in fluid experiences upthrust equal to weight of fluid displaced. That is why ships float, why you feel lighter in water, why a hot air balloon rises. If upthrust > weight, it floats. If upthrust < weight, it sinks.

## 5.4 Density and Relative Density

**Density: rho = Mass / Volume Unit: kg/m^3 | Relative Density = Density of substance / Density of water (no unit)**

Water density = 1000 kg/m3. Iron = 7800 kg/m3 (sinks). Wood = 600 kg/m3 (floats). Ice = 920 kg/m3 (floats, 92% submerged). In the eye, aqueous humour density is close to water, vitreous is gel with similar density.

| Optometry Link - Chapter 5: Intraocular Pressure (IOP) is the most important pressure in optometry. It is pressure inside the eye, maintained by balance of aqueous humour production and drainage. Normal IOP = 10-21 mmHg. High IOP damages optic nerve and causes glaucoma. Tonometers measure IOP by flattening cornea (Goldmann) or by air puff - both use P = F/A principle. 1 mmHg = 133.3 Pa. Always convert in calculations. |
| --- |
| Quick Check 5: Why does a sharp pin hurt more than a blunt one? A diver at 10 m depth in water (rho=1000, g=10) - find pressure due to water. Convert 20 mmHg to Pa. |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|6')::uuid, 'PHY 101', 6, 'Heat, Temperature & Thermal Physics', $nt$## 6.1 Temperature vs Heat - Students Always Confuse These

**Temperature** is a measure of how hot or cold a body is, related to average kinetic energy of its molecules. Unit: Celsius (C) or Kelvin (K). Conversion: K = C + 273. 0 C = 273 K, 100 C = 373 K, -273 C = 0 K (absolute zero, coldest possible). **Heat** is energy transferred due to temperature difference. Unit: Joule (J). Heat flows from hot to cold until temperatures equal. A cup of tea at 80 C has less total heat than a bathtub at 40 C because bathtub has more water (more molecules), even though tea is hotter. Temperature is intensive (does not depend on amount), heat is extensive (depends on amount).

## 6.2 Thermal Expansion

Most materials expand when heated, contract when cooled. Solids expand in length: delta L = alpha L delta T, where alpha = linear expansivity. Liquids expand in volume, gases expand most. Applications: Railway tracks have gaps, bridges have expansion joints, bimetallic strip in thermostat bends because two metals expand differently, mercury in thermometer rises because it expands. In the eye, temperature changes are small, but instruments must be calibrated for temperature - a metal frame expands in hot sun.

## 6.3 Heat Transfer - Three Ways

**Conduction:** Heat through solid by vibration of molecules, no movement of material. Metals are good conductors, wood/plastic are insulators. Example: Metal spoon in hot soup becomes hot.

**Convection:** Heat by movement of fluid. Hot fluid rises, cold sinks, creates convection current. Example: Boiling water, sea breeze, blood circulation carries heat.

**Radiation:** Heat by electromagnetic waves, no medium needed. Example: Sun heating Earth through vacuum, feeling heat from fire without touching. Dark surfaces absorb more, shiny surfaces reflect more.

## 6.4 Specific Heat Capacity and Latent Heat

**Heat: Q = m c delta T where c = specific heat capacity (J/kg K)**

Specific heat capacity is heat needed to raise 1 kg by 1 K. Water has high c = 4200 J/kg K - it takes a lot of heat to warm water, so water is good coolant and stabilises body temperature. Iron has low c = 450 - heats quickly. **Latent heat** is heat for change of state without temperature change: melting (solid to liquid) or boiling (liquid to gas). Q = m L, where L = specific latent heat. When ice melts at 0 C, temperature stays 0 C until all ice melts - heat goes to breaking bonds, not raising temperature.

| Optometry Link: Body temperature is regulated around 37 C. The eye is sensitive to heat - laser surgery uses controlled heat to reshape cornea. Cryotherapy uses extreme cold to treat retinal tears. Understanding heat helps you understand why you must not leave trial lenses in hot sun (they expand and warp). |
| --- |
| Quick Check 6: Convert 37 C to Kelvin. Why does water take longer to boil than iron? Name three ways heat transfers and give one example each. |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|7')::uuid, 'PHY 101', 7, 'Waves, Sound & Vibrations', $nt$## 7.1 What is a Wave?

A wave is a disturbance that transfers energy without transferring matter. Drop a stone in water - ripples travel outwards, but water molecules only move up and down, they do not travel with ripple. Shout - sound travels to friend, but air molecules only vibrate back and forth. Light from sun travels 150 million km to Earth, but no matter travels with it. Waves are how energy moves from place to place.

## 7.2 Types of Waves in Detail

**Transverse:** Vibration perpendicular to travel. Picture a rope: you shake up and down, wave travels horizontally. Has crests (tops) and troughs (bottoms). Examples: light, water ripples, rope, electromagnetic waves. **Longitudinal:** Vibration parallel to travel. Picture a spring: you push and pull, compressions travel along spring. Has compressions (crowded) and rarefactions (spread). Example: sound, earthquake P-waves. **Mechanical:** Needs medium - sound, water. **Electromagnetic:** No medium - light, radio, X-rays can travel in vacuum.

## 7.3 Wave Terms - Learn These Perfectly

**Wavelength (lambda):** Distance between two successive crests or compressions. Unit: m. For light, measured in nm.

**Amplitude (A):** Maximum displacement from rest. Bigger amplitude = more energy, louder sound, brighter light.

**Frequency (f):** Number of complete waves per second. Unit: Hz. Higher frequency = higher pitch for sound, bluer colour for light.

**Period (T):** Time for one complete wave. T = 1/f. If f = 500 Hz, T = 0.002 s.

**Wave Equation: v = f lambda | v = speed, f = frequency, lambda = wavelength**

**Example:** Sound frequency 500 Hz, wavelength 0.68 m, speed = 500 x 0.68 = 340 m/s. Light frequency 5 x 10^14 Hz, speed 3 x 10^8 m/s, wavelength = 3x10^8 / 5x10^14 = 6 x 10^-7 m = 600 nm (orange). Frequency never changes when wave enters new medium - speed and wavelength change, frequency stays same because it is set by source.

## 7.4 Sound Waves - Special Properties

Sound is longitudinal, mechanical, needs medium. Speed in air approx 340 m/s, in water 1480 m/s, in steel 5000 m/s - faster in denser, more elastic media. **Echo:** Reflection of sound. Used in sonar, ultrasound. **Resonance:** When a system is forced at its natural frequency, amplitude becomes large. Example: Swing pushed at right time goes higher, glass shatters when singer hits its natural frequency, tuning fork makes another fork vibrate. **Beats:** When two frequencies close together meet, you hear loud-soft-loud pattern. Beat frequency = |f1 - f2|. Used to tune instruments.

**Doppler Effect:** Apparent frequency changes when source or observer moves. Ambulance approaching sounds higher (frequency increases), moving away sounds lower. Used in Doppler ultrasound to measure blood flow, in astronomy to measure stars moving away.

## 7.5 Stationary Waves

When two identical waves travel in opposite directions and meet, they form a stationary wave with **nodes** (no movement) and **antinodes** (maximum movement). Example: Guitar string, organ pipe. For string fixed at both ends, fundamental frequency f = v / 2L. Shorter string = higher frequency = higher pitch. This is why guitar frets shorten string to raise pitch.

| Optometry Link - Chapter 7: Ultrasound A-scan uses sound waves to measure axial length of eye for cataract surgery - it measures time for echo to return. Hearing and vision are both wave senses - hearing uses sound waves, vision uses light waves. Understanding waves is understanding both. |
| --- |
| Quick Check 7: A wave has f=200 Hz, lambda=1.7 m. Find speed. Why does sound travel faster in water than air? What is Doppler effect? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|8')::uuid, 'PHY 101', 8, 'Light - Reflection, Refraction, Total Internal Reflection', $nt$## 8.1 Nature of Light

Light is an electromagnetic wave, transverse, travels at 3.0 x 10^8 m/s in vacuum - fastest thing in universe. It can travel in vacuum (unlike sound). It shows reflection, refraction, interference, diffraction, polarisation - all wave properties. It also shows photoelectric effect - particle property (photon). This dual nature is modern physics. For PHY 101, treat light as rays travelling in straight lines (geometrical optics) - this is enough for lenses and mirrors.

## 8.2 Reflection - In Full Detail

Reflection is bouncing of light off a surface. **Laws:**

1. Incident ray, reflected ray, and normal (line perpendicular to surface) all lie in same plane.
2. Angle of incidence (i) = Angle of reflection (r). Both measured from normal, NOT from surface - a common mistake. If light hits at 30 degrees to normal, it reflects at 30 degrees to normal, total deviation 60 degrees.

**Plane Mirror:** Image is virtual (cannot be projected on screen), upright, same size as object, same distance behind mirror as object is in front, laterally inverted (left-right swapped). That is why 'AMBULANCE' is written backwards on ambulance - so drivers see it correctly in mirror. **Concave Mirror:** Converging, can form real magnified image. Used in ophthalmoscope, shaving mirror, headlamp reflector. **Convex Mirror:** Diverging, always forms virtual, diminished, upright image with wide field of view. Used in car side mirrors ('objects closer than they appear'), security mirrors in shops.

**Mirror Formula: 1/f = 1/v + 1/u | f = R/2 | Magnification M = -v/u**

> **Worked Example:** Object 20 cm in front of concave mirror f=10 cm. 1/10 = 1/v + 1/20, 1/v = 1/10 - 1/20 = 1/20, v=20 cm. Image is real, at 20 cm, M = -20/20 = -1 (same size, inverted). Negative M means inverted.

## 8.3 Refraction - Why Light Bends

Refraction is bending of light when it passes from one medium to another because speed changes. Light travels slower in denser medium. In air, speed is almost 3x10^8, in water 2.25x10^8, in glass 2.0x10^8. When light enters denser medium at an angle, it bends towards normal and slows down. When it leaves denser to less dense, it bends away from normal and speeds up. If it enters perpendicular (i=0), it does not bend, but still slows down.

**Refractive Index: n = c / v | Snell's Law: n1 sin i = n2 sin r**

Refractive index n has no unit. Air n=1.00, Water 1.33, Glass 1.50, Cornea 1.38, Aqueous 1.33, Lens 1.41, Vitreous 1.34. Higher n means slower light, more bending.

> **Worked Example - Full:** Light from air (n=1.00) into water (n=1.33) at i=45 deg. 1.00 x sin45 = 1.33 x sin r. sin r = 0.7071 / 1.33 = 0.5317. r = sin^-1(0.5317) = 32.1 deg. Light bends towards normal (45 to 32). If you reverse - water to air at 32.1 deg, it bends back to 45 deg.

**Real vs Apparent Depth:** A coin in water appears shallower because light bends away as it leaves water. Apparent depth = Real depth / n. If real depth = 12 cm in water, apparent = 12 / 1.33 = 9.0 cm. This is why a pool looks shallower than it is, and why a fish appears closer to surface.

## 8.4 Total Internal Reflection (TIR) - The Basis of Fibre Optics

When light travels from denser to less dense, at some angle it cannot escape - it reflects back inside. The smallest angle where this happens is **critical angle C**. Formula: sin C = 1/n (for medium to air). For glass n=1.50, sin C = 1/1.5 = 0.6667, C = 41.8 deg. For water n=1.33, C = 48.8 deg. Conditions for TIR:

1. Light must go from denser to less dense.
2. Angle of incidence must be greater than C.

Uses: Fibre optics (endoscopes, internet), prisms in binoculars (instead of mirrors, no silvering needed), diamonds sparkle because high n = small C = many TIRs, mirages on hot roads (hot air less dense, light undergoes TIR). In optometry, gonioscopy uses TIR principle to see angle of eye.

| Common Mistakes - Light: 1) Measuring angles from surface not normal. 2) Forgetting that frequency does not change on refraction, only speed and wavelength. 3) Thinking TIR can happen from air to glass (it cannot, only denser to less dense). 4) Mixing up concave/convex and converging/diverging. |
| --- |
| Quick Check 8: Light goes from glass (n=1.5) to air. Find critical angle. A coin in water (real depth 10 cm) - find apparent depth. State two laws of reflection. |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|9')::uuid, 'PHY 101', 9, 'Lenses, Mirrors, Dispersion, Aberrations & Optical Instruments', $nt$## 9.1 Lenses - The Heart of Optometry

A lens is a transparent material with at least one curved surface that refracts light. There are two main types. **Convex (Converging) Lens:** Thicker in middle than edges. It converges parallel light to a point called principal focus (F). Focal length f is distance from optical centre to F. Power is positive. Used for hyperopia, presbyopia, magnifying glass, camera. **Concave (Diverging) Lens:** Thinner in middle, thicker at edges. It diverges parallel light so it appears to come from a virtual focus behind lens. Power is negative. Used for myopia.

**Lens Power: P = 1 / f f in metres, P in Dioptres (D)**

This is the most important formula in optometry. If f = 25 cm = 0.25 m, P = 1/0.25 = +4.00 D. If f = -50 cm = -0.50 m, P = -2.00 D. Positive = convex, negative = concave. Always convert cm to m first. A +2.00 D lens is weaker than +4.00 D lens (longer focal length).

**Lens Formula: 1/f = 1/v - 1/u (with sign convention) OR 1/f = 1/v + 1/u (simplified, confirm with lecturer)**

Where u = object distance, v = image distance. Magnification M = v/u. If |M| > 1, image magnified. If M negative, image inverted. If M positive, upright.

> **Worked Example:** Object 50 cm from convex lens f=25 cm. 1/25 = 1/v + 1/50 (using simplified), 1/v = 1/25 - 1/50 = 1/50, v = 50 cm. M = 50/50 = 1. Image is same size, real, inverted, at 50 cm on other side. If object is at 30 cm (between F and 2F), image is magnified, beyond 2F.

## 9.2 Combined Lenses

**P_total = P1 + P2 + P3 ... | 1/f_total = 1/f1 + 1/f2 ...**

When lenses are in contact, powers add. +2.50 D and -1.00 D together = +1.50 D. This is how bifocals work - distance power + near addition. Example: Distance +1.00 D, addition +2.00 D, near power = +3.00 D. In the eye, cornea (+43 D) + lens (+19 D) = approx +62 D, but because they are separated, total is approx +60 D, not 62 D - separation reduces total slightly.

## 9.3 Dispersion and Prisms

White light is made of 7 colours: Red, Orange, Yellow, Green, Blue, Indigo, Violet (ROYGBIV). Each colour has different wavelength and slightly different refractive index - violet has highest n, bends most, red has lowest n, bends least. When white light passes through a prism, it splits into spectrum - this is **dispersion**. A prism deviates light towards its base. Deviation for small prism: delta = (n-1) A, where A = apex angle.

**Prism Dioptre:** 1 PD = deviation of 1 cm at 1 m. Prisms are used to correct squint (strabismus) and double vision (diplopia). Base-out prism helps convergent squint, base-in helps divergent. In exams, know base direction: prism deviates light towards base, but image shifts towards apex - patients see image displaced towards apex.

## 9.4 Aberrations - Why Lenses Are Not Perfect

**Chromatic Aberration:** Different colours focus at different points because n depends on colour. White object has coloured fringes. Reduced by using achromatic doublet (convex crown glass + concave flint glass). **Spherical Aberration:** Rays at edge of lens focus differently from central rays because lens surface is spherical. Reduced by using aspheric lens, or stopping down (using smaller aperture). **Astigmatism (lens):** Off-axis rays focus as lines not points. All these are why good lenses are expensive - they correct aberrations. The human eye also has aberrations, but brain compensates.

## 9.5 Optical Instruments

**Magnifying Glass (Simple Microscope):** Short focus convex lens, object inside F, forms virtual magnified upright image. Magnification M = 1 + D/f, D=25 cm (near point). If f=5 cm, M=1+25/5=6x.

**Compound Microscope:** Objective (short f) forms real magnified image, eyepiece (acts as magnifier) magnifies further. Total M = Mo x Me. Example: 10x objective, 10x eyepiece = 100x. Used in slit lamp biomicroscope to see cornea, lens, retina in detail.

**Telescope:** For distant objects. Astronomical: M = -fo/fe, inverted image (okay for stars). Galilean: M = fo/fe, erect image, used in opera glasses and low-vision aids.

**Camera:** Lens = eye lens, Aperture = iris, Shutter = eyelid, Film/Sensor = retina. f-number = f / diameter. Smaller f-number = larger aperture = more light, shallower depth of field.

| Common Mistakes - Lenses: 1) Forgetting to convert cm to m for P=1/f. 2) Confusing real/virtual - real can be projected, virtual cannot. 3) Thinking concave lens can form real image (it cannot alone). 4) Forgetting sign - convex +, concave -. |
| --- |
| Quick Check 9: A lens has f=20 cm. Find power. Two lenses +3.00 D and -1.00 D in contact - find combined power and focal length. Why does white light split in a prism? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|10')::uuid, 'PHY 101', 10, 'The Human Eye in Full Detail - Anatomy, Optics & Refractive Errors', $nt$## 10.1 The Eye as a Camera - But Far Better

The eye is a natural optical instrument, more sophisticated than any camera. It forms a real, inverted, diminished image on the retina, and the brain flips it upright and interprets it. It can adapt to light from bright sunlight to dim starlight (factor of 10 billion), focus from infinity to 25 cm in less than a second, and distinguish millions of colours. No camera can do all that.

| Part of Eye | What It Does | Physics Principle |
| --- | --- | --- |
| Cornea | Main refracting surface, ~+43 D, 2/3 of eye power | Refraction, n=1.38 |
| Aqueous Humour | Fills front chamber, nourishes cornea, maintains IOP | Fluid pressure, n=1.33 |
| Iris | Coloured part, controls light | Aperture, like camera diaphragm |
| Pupil | Opening in iris, 2-8 mm diameter | Aperture, controls light, depth of focus, aberrations |
| Crystalline Lens | Fine focusing, ~+19 D, changes shape | Accommodation, variable focal length, n=1.41 |
| Ciliary Muscle | Changes lens shape | Force, Hooke's law, elasticity |
| Vitreous | Gel filling back of eye, maintains shape | n=1.34, 99% water |
| Retina | Light-sensitive layer, rods & cones | Photochemical, photoelectric effect |
| Fovea | Centre of sharpest vision, only cones | Highest acuity, 1 minute of arc |
| Optic Nerve | Carries signals to brain | Electrical impulses |

## 10.2 How the Eye Focuses - Accommodation

When you look at a distant object (infinity), light enters eye as parallel rays. Ciliary muscle is relaxed, lens is thin, power is low, image focuses on retina. When you look at near object (e.g. book at 25 cm), light enters as diverging rays. To focus them, eye must increase power. Ciliary muscle contracts, zonules relax, lens becomes more convex (thicker), power increases, focal length shortens, image still falls on retina. This process is **accommodation**. It is automatic and fast. Young people have large amplitude (about 14 D at age 10), old people have small amplitude (about 1 D at age 60) - that is why old people need reading glasses.

**Accommodation Amplitude: A = 1 / Near Point - 1 / Far Point (in metres, result in Dioptres)**

Example: Far point infinity (1/infinity = 0), near point 25 cm = 0.25 m, A = 1/0.25 - 0 = 4 D. This is typical for a young adult. If near point recedes to 50 cm, A = 2 D - presbyopia.

## 10.3 Refractive Errors - Explained Completely

**Emmetropia:** Normal eye. Parallel light focuses exactly on retina when relaxed. No correction needed. **Ametropia:** Any refractive error.

### Myopia (Short-sightedness)

Image forms IN FRONT of retina. Causes: Eyeball too long (axial myopia, most common) or lens/cornea too powerful (refractive myopia). Patient sees near clearly, far blurred. They squint to see far (pinhole effect improves focus). Correction: **Concave (diverging) lens** - it diverges light before it enters eye, so it focuses further back, onto retina. Prescription is negative, e.g. -2.00 D. Far point is finite - a -2.00 D myope has far point at 1/2 = 0.50 m = 50 cm - they see clearly only up to 50 cm without glasses.

### Hyperopia (Long-sightedness)

Image forms BEHIND retina. Causes: Eyeball too short or lens/cornea too weak. Young hyperopes can accommodate to compensate, so they may see clearly but get eye strain and headache. Older hyperopes cannot compensate. Correction: **Convex (converging) lens** - it converges light before it enters eye, so it focuses forward onto retina. Prescription positive, e.g. +2.00 D.

### Astigmatism

Cornea (or lens) has different curvature in different meridians - like a rugby ball, not a football. Light focuses as two lines, not one point. Patient sees blurred at all distances, horizontal and vertical lines have different clarity, may tilt head. Correction: **Cylindrical lens** - power in one meridian only. Prescription written as Sphere / Cylinder x Axis, e.g. -1.00 / -0.50 x 180. Axis tells orientation of cylinder.

### Presbyopia

Not a refractive error, but loss of accommodation with age. Lens becomes harder, ciliary muscle weaker, near point recedes. Starts around age 40. Patient holds book further away to read ('long arms'). Correction: **Convex lens for near** - reading glasses, bifocals (distance top, near bottom), or progressive lenses (gradual change). Addition is typically +1.00 D at 40, +2.50 D at 60.

### Anisometropia and Aniseikonia

Anisometropia: Different power in two eyes, e.g. Right -1.00 D, Left -4.00 D. Brain struggles to fuse images of different sizes. Aniseikonia: Images are different sizes. Corrected with contact lenses (closer to eye, less size difference) rather than spectacles.

## 10.4 Visual Acuity and Colour Vision

**Visual Acuity** is sharpness of vision. Measured with Snellen chart at 6 m. 6/6 means you see at 6 m what normal eye sees at 6 m. 6/60 means you see at 6 m what normal sees at 60 m - very poor. 6/5 is better than normal. Minimum angle of resolution for 6/6 is 1 minute of arc (1/60 degree). Acuity depends on fovea, pupil size, aberrations, diffraction.

**Colour Vision:** Cones are of three types: Red (L), Green (M), Blue (S). Colour blindness is usually red-green, more common in males (X-linked). Ishihara plates test colour vision using dots that form numbers only visible to normal colour vision.

| Exam Diagram - You Must Be Able To Draw: 1) Myopic eye: parallel rays focus in front of retina, then concave lens diverges rays to focus on retina. 2) Hyperopic eye: parallel rays focus behind retina, then convex lens converges rays to focus on retina. Label cornea, lens, retina, focal point, lens type. This diagram alone can earn 10 marks. |
| --- |
| Quick Check 10: Explain myopia and hyperopia with diagrams in words. A patient has -3.00 D myopia. What is their far point? Why does presbyopia start at age 40? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|11')::uuid, 'PHY 101', 11, 'Electricity, Magnetism & Electrical Instruments', $nt$## 11.1 Electric Charge and Current

All matter is made of atoms with protons (+), electrons (-), neutrons (0). **Charge** is a property of protons/electrons. Like charges repel, unlike attract. Charge is measured in Coulombs (C). One electron has charge -1.6 x 10^-19 C. **Current** is flow of charge. I = Q / t. Unit: Ampere (A). 1 A = 1 Coulomb per second. In wires, electrons flow from negative to positive, but conventional current is taken as positive to negative (historical). In the eye, current is flow of ions (Na+, K+) in nerve cells, not electrons.

## 11.2 Voltage, Resistance and Ohm's Law

**Voltage (V)** is energy per unit charge, push that drives current. Unit: Volt (V). **Resistance (R)** is opposition to current. Unit: Ohm (Omega). Good conductors (copper, aluminium) have low resistance, insulators (plastic, rubber, wood) have high resistance, semiconductors (silicon) are in between.

**Ohm's Law: V = I R | Resistance: R = rho L / A where rho = resistivity, L = length, A = area**

**Example:** Current 2 A through 5 ohm resistor. V = 2 x 5 = 10 V. Longer wire = more resistance, thicker wire = less resistance, hotter wire = more resistance. This is why a long extension cable gets hot if overloaded.

## 11.3 Series and Parallel Circuits

**Series:** Components in one line, same current through all, voltage divides, total resistance adds: R = R1 + R2. If one bulb fails, all go off (like old Christmas lights). **Parallel:** Components in separate branches, same voltage across all, current divides, total resistance: 1/R = 1/R1 + 1/R2. If one bulb fails, others stay on (like house wiring). Household is parallel so you can switch off one room without affecting others.

> **Worked Example:** 4 ohm and 6 ohm in series: R = 10 ohm. In parallel: 1/R = 1/4 + 1/6 = 5/12, R = 12/5 = 2.4 ohm. Parallel resistance is always less than smallest resistor - a useful check.

## 11.4 Electric Power and Energy

**Power: P = I V = I^2 R = V^2 / R | Energy: E = P t**

A slit lamp at 12 V drawing 2.5 A uses P = 30 W. In 30 minutes (1800 s), energy = 30 x 1800 = 54,000 J = 0.015 kWh. Electricity bills are in kWh (units). 1 kWh = 3.6 million Joules. Always check power rating of instruments - overloading causes heating and fire.

## 11.5 Magnetism and Electromagnetism

Magnets have North and South poles. Like poles repel, unlike attract. Magnetic field lines go from North to South outside magnet, South to North inside. Earth is a giant magnet - compass points north because Earth's magnetic south is near geographic north. **Electromagnet:** When current flows through coil, it creates magnetic field like a bar magnet. Stronger with more turns, higher current, iron core. Used in motors, relays, MRI.

**Electromagnetic Induction:** When magnetic flux through a coil changes, an EMF is induced. This is Faraday's Law, basis of generators (mechanical to electrical) and transformers (change voltage). **Transformer:** Vp / Vs = Np / Ns. Step-up increases voltage, step-down decreases. Used in power supply for ophthalmic instruments to convert mains 230 V to safe 12 V.

## 11.6 Electrical Safety in Clinic

Water + electricity = danger. Never touch electrical equipment with wet hands. Never overload sockets. Check cables for damage. Use earth wire - it provides safe path for fault current. Fuse blows when current too high, breaking circuit. In eye clinic, instruments must be earthed and regularly tested (PAT testing). Patients with pacemakers need care with some electrical tests.

| Optometry Link - Chapter 11: Slit lamp, retinoscope, ophthalmoscope, phoropter, autorefractor, OCT, visual field analyser - all are electrical and optical instruments. ERG (electroretinogram) measures electrical activity of retina in response to light - it is literally Ohm's law in the eye. EOG measures eye movements via electrical potentials. Understanding electricity makes you a safer clinician. |
| --- |
| Quick Check 11: A 12 V bulb draws 2 A. Find power and resistance. Two resistors 3 ohm and 6 ohm in parallel - find total. Why is house wiring parallel not series? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 101|12')::uuid, 'PHY 101', 12, 'Final Revision - Formula Master Sheet, Exam Strategy & 60 Practice Questions', $nt$## 12.1 Formula Master Sheet - Memorise These

Measurement: Density = m/V | Pressure = F/A | % Error = (|Measured-True|/True) x 100% Motion: v = u + at | s = ut + 1/2 at^2 | v^2 = u^2 + 2as | a = (v-u)/t

Forces: F = ma | W = mg | p = mv | F = mv^2/r

Work/Energy: W = Fd cos theta | KE = 1/2 mv^2 | PE = mgh | P = W/t

Fluids: P = rho g h | Upthrust = weight of fluid displaced

Heat: Q = mc delta T | Q = mL | K = C + 273

Waves: v = f lambda | T = 1/f | Beats = |f1 - f2|

Light: n = c/v | n1 sin i = n2 sin r | sin C = 1/n | n = Real/Apparent

Mirrors/Lenses: 1/f = 1/v + 1/u | M = v/u | P = 1/f (f in m) | P total = P1 + P2 Electricity: V = IR | P = IV = I^2 R | Series: R = R1+R2 | Parallel: 1/R = 1/R1 + 1/R2

## 12.2 Exam Strategy - How to Score High in PHY 101

**Read question twice:** Underline given values, unknown, and unit required. Many students answer wrong quantity because they rush.

**Write formula first:** Even if you cannot finish, formula earns method marks. Example: 'P = 1/f, f = 0.25 m, P = 4.00 D' - show every step.

**Convert units first:** cm to m, mm to m, minutes to seconds. Write conversion line.

**Draw diagrams:** For optics, always draw ray diagram, label normal, incident, reflected/refracted, F, retina, lens. Diagrams earn marks even if calculation is wrong.

**Check sign and sense:** Does answer make sense? Lens power of 400 D is impossible. Speed of 300 m/s for a car is impossible. If answer is absurd, re-check conversion.

**Manage time:** 2-hour exam, 5 questions = 24 minutes per question. Do easiest first, do not spend 40 minutes on one question.

**Practice past questions:** PHY 101 questions repeat - Snell's law, lens power, motion equations, Ohm's law appear every year.

## 12.3 60 Practice Questions - Try All Without Looking

Section A - Mechanics (Q1-15):

1. Define velocity and acceleration.
2. Car accelerates from 0 to 20 m/s in 5 s, find a and s.
3. Ball thrown up 30 m/s, find max height.
4. State Newton's three laws with examples.
5. Force 50 N on 10 kg, find a.
6. Define momentum, calculate p for 2 kg at 5 m/s.
7. Define work, when is work zero?
8. 2 kg lifted to 5 m, find PE.
9. Define power, 100 W bulb in 1 hour, find energy.
10. State conservation of energy.
11. Define pressure, why sharp needle pierces?
12. Pressure at 10 m depth in water.
13. Convert 15 mmHg to Pa.
14. Define density, find density of 200 g in 50 cm3.
15. State Archimedes principle.

Section B - Heat & Waves (Q16-30):

16. Distinguish temperature and heat.
17. Convert 37 C to K.

18. Name 3 ways heat transfers with examples.
19. Define specific heat capacity.
20. Define wavelength, frequency, amplitude.
21. Wave f=500 Hz, lambda=0.68 m, find v.
22. Distinguish transverse and longitudinal waves.
23. What is resonance?
24. What is Doppler effect?
25. Define echo, how is it used?
26. Sound speed in air 340 m/s, f=256 Hz, find lambda.
27. Why does frequency not change on refraction?
28. What is stationary wave?
29. Define beats.
30. Why does sound travel faster in steel than air?

Section C - Light & Eye (Q31-50):

31. State laws of reflection.
32. Define refractive index.
33. Snell's law: air to water, i=45 deg, find r.
34. Define critical angle, find for glass n=1.5.
35. State conditions for TIR.
36. Define lens power, f=25 cm, find P.
37. Convex vs concave lens, uses.
38. Two lenses +2.50 D and -1.00 D in contact, find total.
39. Draw myopia and correction.
40. Draw hyperopia and correction.
41. Define astigmatism, correction.
42. Define accommodation, presbyopia.
43. Function of cornea, iris, lens, retina.
44. What is dispersion? Why does prism split white light?
45. Define focal length.
46. Object 20 cm from concave mirror f=10 cm, find v and M.
47. Define apparent depth, real 12 cm in water, find apparent.
48. What is prism dioptre?
49. Define chromatic aberration.
50. Why does a pool look shallower?

Section D - Electricity (Q51-60):

51. State Ohm's law.
52. Current 2 A through 5 ohm, find V.
53. Resistors 4 ohm and 6 ohm in series and parallel, find total.
54. Define electric field, potential.
55. Slit lamp 12 V, 2.5 A, find power.
56. Define power, P=IV.
57. Why is house wiring parallel?
58. Define electromagnet.
59. State Faraday's law.
60. Explain why eye can be considered optical instrument.

**You have finished the long note. Now go and practise. Physics rewards those who practise, not those who only read.**

Prepared for Optometry Students - PHY 101 Long Detailed Note$nt$, true) on conflict (id) do nothing;
-- PHY 104
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|1')::uuid, 'PHY 104', 1, 'Simple Harmonic Motion & Vibrations in Full Detail', $nt$## 1.1 What is Oscillation?

Oscillation is to-and-fro motion about a fixed equilibrium position. A pendulum swings left-right-left, a mass on a spring goes up-down-up, a guitar string vibrates, your eardrum vibrates when sound arrives, the atoms in a solid vibrate. Equilibrium is the position where the body would rest if left alone - the centre. When you displace the body from equilibrium and release it, a restoring force pulls it back. That restoring force is the key to all oscillations.

Imagine a child on a swing. You push her, she goes forward, gravity pulls her back, she passes centre, goes backward, gravity pulls her forward again. She keeps oscillating. If there were no friction, she would oscillate forever. In real life, friction (air, hinges) slowly reduces amplitude - this is damping.

## 1.2 Simple Harmonic Motion - Definition

**Simple Harmonic Motion (SHM)** is a special, very clean type of oscillation where: (1) Acceleration is proportional to displacement from equilibrium, (2) Acceleration is always directed towards equilibrium (opposite to displacement). In symbols:

**a = - omega^2 x**

The negative sign is crucial - it means acceleration is opposite to displacement. If x is positive (to the right), a is negative (to the left). If x is negative, a is positive. This is what makes the motion oscillate instead of flying away. Omega (omega) is angular frequency, a measure of how fast it oscillates. The bigger omega, the faster the oscillation.

Examples of SHM: Simple pendulum for small angles, mass on spring, tuning fork prong, liquid in U-tube, a floating cork bobbing. Not all oscillations are SHM - a bouncing ball is not SHM because its acceleration is constant (gravity) except at bounce. SHM requires acceleration to change with displacement.

## 1.3 Terms - Amplitude, Period, Frequency

**Amplitude (A):** Maximum displacement from equilibrium. Unit: m. Bigger amplitude = more energy. Energy in SHM is proportional to A^2 - double amplitude, quadruple energy.

**Period (T):** Time for one complete oscillation - e.g. from centre to right, to left, back to centre. Unit: s.

**Frequency (f):** Number of oscillations per second. f = 1/T. Unit: Hz. If T = 0.5 s, f = 2 Hz (two oscillations per second).

**Angular frequency (omega):** omega = 2 pi f = 2 pi / T. Unit: rad/s. It is like frequency but in radians.

**Phase (phi):** Where in the cycle the motion starts. If you start at centre going right, phase is different from starting at maximum. Phase tells you the starting point.

## 1.4 Equations of SHM - Displacement, Velocity, Acceleration

**Displacement: x = A sin(omega t + phi) | Velocity: v = A omega cos(omega t + phi) | Acceleration: a = - omega^2 x**

Look at what these mean physically: When displacement is maximum (at ends), velocity is zero (it momentarily stops to turn back), acceleration is maximum (strongest pull back). When displacement is zero (at centre), velocity is maximum (fastest), acceleration is zero (no pull at centre). This is exactly like a swing - fastest at bottom, momentarily still at top, strongest pull at top.

Energy in SHM constantly converts: At ends, all energy is potential (stored in spring or height). At centre, all energy is kinetic (motion). In between, it is mixed. Total energy is constant if no friction: E = (1/2) m omega^2 A^2 = (1/2) k A^2 for a spring.

## 1.5 Simple Pendulum - Derivation and Meaning

A simple pendulum is a small heavy bob on a light inextensible string. When displaced by small angle theta, gravity has a component that pulls it back: F = - mg sin theta. For small angles, sin theta approx theta = x / L (where x is displacement along arc, L is length). So F = - (mg / L) x. This is of the form F = - k x, so it is SHM. Using F = ma and a = - omega^2 x, we get omega^2 = g / L.

**Period of Simple Pendulum: T = 2 pi sqrt(L / g)**

Three profound conclusions: (1) Period depends on length and gravity only - not mass, not amplitude (for small angles). A heavy bob and light bob with same length have same period. (2) Longer pendulum = longer period (slower). A 1 m pendulum has T approx 2 s (1 s each way - used in grandfather clocks). (3) On Moon, g is smaller, so T is longer - pendulum swings slower on Moon. This is how we can measure g: measure L and T, rearrange to g = 4 pi^2 L / T^2. In PHY 107 practical, you do exactly this.

## 1.6 Mass on a Spring

**Period: T = 2 pi sqrt(m / k) where k = spring constant (N/m), m = mass**

Stiffer spring (larger k) = shorter period (faster oscillation). Heavier mass = longer period (slower). This is why a car with heavy load bounces slower, why a stiff diving board vibrates faster. Spring constant k is force per unit extension: k = F / e. If you hang 10 N and it extends 0.05 m, k = 10 / 0.05 = 200 N/m.

## 1.7 Damped, Forced Oscillation and Resonance

**Damped:** Amplitude decreases due to friction, air resistance, viscosity. Example: Swing eventually stops, pendulum in water stops quickly. Damping is useful - shock absorbers in cars damp oscillations, otherwise car would bounce forever. **Forced:** An external periodic force drives the system. Example: Pushing swing at right time, a motor vibrating a bridge. **Resonance:** When driving frequency equals natural frequency, amplitude becomes very large. Example: Singer shattering glass, bridge collapsing in wind (Tacoma Narrows), a child on swing going higher when pushed at right moment. Resonance is powerful - it can be useful (tuning a radio, hearing) or dangerous (buildings in earthquakes).

| Optometry Link - Ch 1: The ciliary muscle and lens show elastic, spring-like behaviour. The eardrum and cochlea work by resonance - different parts resonate to different frequencies, allowing us to hear different pitches. Understanding SHM helps you understand sound, light waves, and even the vibration of atoms in a laser. |
| --- |
| Quick Check 1: A pendulum has L=0.25 m, g=10. Find T. A mass 0.5 kg on spring k=200 N/m - find T. Why does period not depend on mass for pendulum but does for spring? At which point is velocity maximum in SHM? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|2')::uuid, 'PHY 104', 2, 'Wave Motion - Types, Properties & Wave Equation', $nt$## 2.1 What is a Wave?

A wave is a disturbance that transfers energy without transferring matter. Drop a stone in a pond - ripples travel outwards, but a leaf floating on water only bobs up and down, it does not travel with the ripple. Shout to a friend - sound travels, but air molecules only vibrate back and forth, they do not travel from you to your friend. Light from the sun travels 150 million km, but no matter travels with it. Waves are how energy moves.

## 2.2 Transverse vs Longitudinal - With Pictures in Words

**Transverse Wave:** Vibration is PERPENDICULAR to direction of travel. Picture a rope: you shake your hand up and down, the wave travels horizontally along the rope, but each point of rope moves up and down. It has crests (tops) and troughs (bottoms). Examples: light, water ripples, rope wave, electromagnetic waves. You can polarise transverse waves (we will see in Chapter 5) because they vibrate in a plane.

**Longitudinal Wave:** Vibration is PARALLEL to direction of travel. Picture a spring (slinky): you push and pull one end, compressions travel along the spring, but each coil moves back and forth along the spring. It has compressions (crowded coils) and rarefactions (spread coils). Example: sound, earthquake P-waves. You cannot polarise longitudinal waves because they vibrate along travel direction.

## 2.3 Mechanical vs Electromagnetic

**Mechanical Wave:** Needs a medium (solid, liquid, gas). Cannot travel in vacuum. Examples: sound, water, seismic. Speed depends on medium - sound is faster in steel than air.

**Electromagnetic Wave:** No medium needed, can travel in vacuum at 3.0 x 10^8 m/s. Examples: light, radio, microwaves, X-rays, gamma rays. All are transverse, all travel at same speed in vacuum, differ only in frequency/wavelength.

## 2.4 Wave Terms - Learn Perfectly

**Wavelength (lambda):** Distance between two successive crests, or two successive compressions. Unit: m. For light, measured in nanometres (nm). 1 nm = 10^-9 m.

**Amplitude (A):** Maximum displacement from rest. Bigger amplitude = more energy. For sound, bigger amplitude = louder. For light, bigger amplitude = brighter.

**Frequency (f):** Number of complete waves per second. Unit: Hz. For sound, higher frequency = higher pitch. For light, higher frequency = bluer colour (violet higher than red).

**Period (T):** Time for one complete wave. T = 1/f.

**Wave Equation: v = f lambda**

Derivation: In one period T, wave travels one wavelength lambda. So speed v = distance / time = lambda / T = lambda x (1/T) = lambda x f. This is the most used equation in waves. If frequency doubles and speed stays same, wavelength halves. If wave enters new medium, frequency stays same (set by source), speed changes, so wavelength changes.

> **Worked Examples:** 1) Sound f=500 Hz, lambda=0.68 m, v=500 x 0.68=340 m/s. 2) Light f=5 x 10^14 Hz, v=3 x 10^8 m/s, lambda=3x10^8 / 5x10^14 = 6 x 10^-7 m = 600 nm (orange). 3) Radio f=100 MHz = 100 x 10^6 Hz, lambda=3x10^8 / 100x10^6 = 3 m.

## 2.5 Electromagnetic Spectrum - The Full Family

Electromagnetic waves form a spectrum from low frequency (long wavelength) to high frequency (short wavelength). In order: Radio waves (longest, for radio/TV), Microwaves (cooking, radar, phone), Infrared (heat, remote control, night vision), Visible Light (only tiny part we see, 400-700 nm), Ultraviolet (sunburn, sterilisation), X-rays (medical imaging), Gamma rays (shortest, from nucleus, cancer treatment). All travel at same speed in vacuum, all are transverse, all can be reflected, refracted, diffracted, polarised.

| Colour of Visible Light | Wavelength approx | Frequency approx | Energy |
| --- | --- | --- | --- |
| Violet | 400-450 nm | Highest | Highest |
| Blue | 450-495 nm |  |  |
| Green | 495-570 nm |  |  |
| Yellow | 570-590 nm |  |  |
| Orange | 590-620 nm |  |  |
| Red | 620-700 nm | Lowest | Lowest |

Violet has shortest wavelength, highest frequency, highest energy, bends most in prism. Red has longest wavelength, lowest frequency, lowest energy, bends least. This is why dispersion splits white light - each colour has different refractive index.

## 2.6 Superposition, Reflection, Refraction, Diffraction

**Superposition Principle:** When two waves meet, resultant displacement = sum of individual displacements. If crest meets crest, they add (bigger crest). If crest meets trough, they cancel. This leads to interference (Chapter 5), beats, and standing waves. **Reflection:** Wave bounces off surface, angle i = angle r. **Refraction:** Wave bends when speed changes in new medium. **Diffraction:** Wave bends around corners and spreads through small openings. All waves show these - if something shows interference and diffraction, it must be a wave. This is how we proved light is a wave.

| Common Mistakes - Waves: 1) Thinking wavelength and frequency both change on refraction - only wavelength and speed change, frequency stays same. 2) Confusing amplitude and wavelength. 3) Thinking sound can travel in vacuum (it cannot). 4) Forgetting to convert nm to m in calculations. |
| --- |
| Quick Check 2: A wave has f=200 Hz, lambda=1.7 m. Find v. Light in glass has v=2 x 10^8 m/s, f=5 x 10^14 Hz. Find lambda in glass. Why does frequency not change when light enters glass? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|3')::uuid, 'PHY 104', 3, 'Sound Waves, Stationary Waves, Resonance & Doppler', $nt$## 3.1 Sound - A Longitudinal Mechanical Wave

Sound is produced by vibrating objects - vocal cords, guitar string, tuning fork, drum skin. The vibration creates compressions and rarefactions in air that travel to your ear, making your eardrum vibrate. Sound needs a medium - in vacuum, there is no sound (in space, no one can hear you scream). Speed: Air approx 340 m/s, Water approx 1480 m/s, Steel approx 5000 m/s. Why faster in steel? Because steel is more elastic and molecules are closer - disturbance transfers faster. In general, sound is faster in solids than liquids than gases.

Loudness depends on amplitude - bigger vibration = louder sound. Pitch depends on frequency - higher frequency = higher pitch. A woman's voice is typically higher frequency than a man's. Quality (timbre) depends on overtones - why piano and guitar sound different even at same note.

## 3.2 Echo and Ultrasound

**Echo:** Reflection of sound. If you shout in a valley, sound reflects off hill and returns. Distance = (speed x time) / 2 (divided by 2 because sound goes and returns). Bats use echo (echolocation) to find insects in dark. Ships use sonar to find depth. **Ultrasound:** Sound with frequency above 20,000 Hz, beyond human hearing (human range 20 Hz to 20,000 Hz). Dogs hear up to 45,000 Hz. Ultrasound is used in medical imaging - it reflects off tissues and creates images without radiation. In optometry, **A-scan ultrasound** measures axial length of eye for cataract surgery: it sends ultrasound pulse, measures time for echo from retina, calculates distance. B-scan creates 2D image of eye when media is opaque (e.g. dense cataract).

## 3.3 Stationary / Standing Waves - Nodes and Antinodes

When two identical waves travel in opposite directions and meet, they form a stationary wave that does not appear to travel - it just vibrates in place. It has **nodes** (points of zero displacement, always still) and **antinodes** (points of maximum displacement, vibrating most). Example: Guitar string plucked - it forms standing wave with nodes at ends (fixed) and antinode in middle. Organ pipe, flute, and even the cochlea in your ear use standing waves.

For a string fixed at both ends: Fundamental (1st harmonic) has 1 antinode, wavelength = 2L, frequency f1 = v / 2L. 2nd harmonic has 2 antinodes, f2 = 2f1. 3rd harmonic f3 = 3f1. Shorter string = higher frequency = higher pitch. This is why guitar frets shorten string to raise pitch, why a short vocal cord gives high voice.

For pipes: **Open pipe** (both ends open, e.g. flute): Both ends are antinodes. Fundamental lambda = 2L, f = v/2L. **Closed pipe** (one end closed, e.g. bottle, ear canal): Closed end is node, open end is antinode. Fundamental lambda = 4L, f = v/4L. Closed pipe gives lower note than open pipe of same length.

## 3.4 Resonance - When Small Force Creates Large Effect

Resonance is when a system is driven at its natural frequency, so amplitude becomes very large. Push a swing at its natural frequency and it goes higher and higher. Sing the right note and a wine glass shatters - sound waves force glass to vibrate at its natural frequency, amplitude grows until it breaks. In the ear, different parts of basilar membrane resonate to different frequencies, allowing us to distinguish pitch. In buildings, resonance during earthquakes can cause collapse if building's natural frequency matches earthquake frequency - engineers design to avoid this.

## 3.5 Beats

When two waves of slightly different frequencies meet, you hear loud-soft-loud pattern called beats. Beat frequency = |f1 - f2|. Example: Two tuning forks 256 Hz and 260 Hz together give beats of 4 Hz (4 beats per second). Piano tuners use beats - they tune until beats disappear (frequencies equal). In optometry, beats are not directly used, but the idea of two waves interfering is the basis of OCT (see Chapter 10).

## 3.6 Doppler Effect - Why Ambulance Sounds Different

When a source moves towards you, waves are squeezed together (wavelength shorter, frequency higher), so you hear higher pitch. When it moves away, waves are stretched (wavelength longer, frequency lower), so you hear lower pitch. This is Doppler effect. It happens for sound and light (redshift for receding stars). Uses: Police radar measures car speed by Doppler shift of radio waves, Doppler ultrasound measures blood flow in retinal vessels - if blood moves towards probe, frequency increases, if away, decreases. From shift, velocity of blood can be calculated. This helps diagnose retinal vein occlusion.

**Doppler (sound, source moving): f' = f x v / (v - vs) approaching | f' = f x v / (v + vs) receding**

| Optometry Link - Ch 3: Hearing tests use pure tones at different frequencies. Ultrasound biometry uses sound echoes. Doppler ultrasound uses frequency shift to measure retinal blood flow. The ear and eye are both wave detectors - one for sound, one for light. |
| --- |
| Quick Check 3: A tuning fork 512 Hz is heard with beats of 4 Hz with another fork. What could the other frequency be? Why does an ambulance sound higher as it approaches? A pipe closed at one end, length 0.85 m, v=340 m/s - find fundamental frequency. |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|4')::uuid, 'PHY 104', 4, 'Geometrical Optics - Reflection, Refraction, TIR, Lenses & Prisms', $nt$## 4.1 Geometrical Optics - Light as Rays

Geometrical optics treats light as rays travelling in straight lines. It ignores wave nature and is enough for mirrors, lenses, prisms, and the eye. It works when objects are much larger than wavelength (which is true for lenses, mirrors). For very small objects (like slits), we need physical optics (Chapter 5). In this chapter, we use rays, normal, angles, and simple geometry.

## 4.2 Reflection in Full Detail

Reflection is bouncing of light off a surface. Laws: (1) Incident ray, reflected ray, and normal all lie in same plane. (2) Angle of incidence = Angle of reflection. Both angles measured from normal, not surface. Normal is imaginary line perpendicular to surface at point of incidence.

**Plane Mirror:** Image is virtual (cannot be projected on screen, appears behind mirror), upright, same size, same distance behind as object is in front, laterally inverted (left-right swapped). Why laterally inverted? Because mirror reverses front-back, not left-right, but our brain interprets it as left-right. Ambulance is written backwards so it reads correctly in mirror.

**Spherical Mirrors:** Concave (converging) - like inside of spoon, converges light, can form real magnified image. Used in ophthalmoscope reflectors, shaving mirrors, headlamp reflectors, solar concentrators. Convex (diverging) - like outside of spoon, diverges light, always forms virtual, diminished, upright image with wide field of view. Used in car side mirrors, security mirrors, blind corners.

**Mirror Formula: 1/f = 1/v + 1/u | f = R/2 | Magnification: M = -v/u**

Sign convention: Distances in front of mirror are positive, behind are negative in some conventions - confirm with your lecturer. Magnification negative means inverted, positive means upright. |M| > 1 means magnified, < 1 means diminished.

> **Worked Example:** Object 30 cm in front of concave mirror f=10 cm. 1/10 = 1/v + 1/30, 1/v = 1/10 - 1/30 = (3-1)/30 = 2/30 = 1/15, v=15 cm. M = -15/30 = -0.5. Image is real (v positive), at 15 cm, half size, inverted. If object is inside F (e.g. 5 cm), image becomes virtual, magnified, upright - this is how shaving mirror works.

## 4.3 Refraction - Why Light Bends

Refraction is bending of light when it passes from one medium to another because speed changes. Light travels at 3.0 x 10^8 m/s in vacuum, 2.25 x 10^8 in water, 2.0 x 10^8 in glass, 2.17 x 10^8 in cornea. When light enters denser medium at an angle, it slows down and bends TOWARDS normal. When it leaves denser to less dense, it speeds up and bends AWAY from normal. If it enters perpendicular (i=0), it does not bend, but still slows down.

**Refractive Index: n = c / v | Snell's Law: n1 sin i = n2 sin r** n has no unit. Higher n = slower light, more bending. Values: Air 1.00, Water 1.33, Cornea 1.38, Aqueous 1.33, Crystalline Lens 1.41, Vitreous 1.34, Crown Glass 1.52, Flint Glass 1.65, Diamond 2.42 (very high, sparkles).

> **Worked Example - Full:** Light from air (n=1.00) into glass (n=1.50) at i=60 deg. 1.00 x sin60 = 1.50 x sin r. sin r = 0.866 / 1.50 = 0.577. r = 35.3 deg. Light bends towards normal (60 to 35). Reverse: Glass to air at 35.3 deg, it bends back to 60 deg. This reversibility is important - light path is reversible.

**Real vs Apparent Depth:** A coin in water appears shallower because light bends away as it leaves water, so your eye traces rays back to a shallower position. Apparent depth = Real depth / n. If real depth = 12 cm in water, apparent = 12 / 1.33 = 9.02 cm. A fish in water appears closer to surface, a pool appears shallower - dangerous for diving. In the eye, apparent position of objects in water is shifted.

## 4.4 Total Internal Reflection - The Basis of Fibre Optics

When light goes from denser to less dense, at some angle it cannot escape - it reflects back inside. The smallest angle where this happens is critical angle C. sin C = 1/n (for medium to air). For glass n=1.50, sin C = 0.6667, C=41.8 deg. For water n=1.33, C=48.8 deg. For diamond n=2.42, C=24.4 deg (very small, so many TIRs, sparkles).

Conditions: (1) Light must go from denser to less dense. (2) Angle of incidence must be > C. If i < C, some light refracts out, some reflects. If i > C, ALL light reflects - total internal reflection, no loss. This is why fibre optics are so efficient - light bounces inside fibre with almost no loss.

Uses: Fibre optics (endoscopes, internet), prisms in binoculars (use TIR instead of mirrors, no silvering to tarnish), diamonds, mirages (hot road: hot air less dense, light undergoes TIR, looks like water), gonioscopy (uses prism to overcome TIR at cornea to see angle of eye).

## 4.5 Lenses - The Heart of Optometry

A lens is transparent material with at least one curved surface. **Convex (Converging):** Thicker in middle, converges parallel light to principal focus F. Power positive. Used for hyperopia, presbyopia, magnifying glass, camera. **Concave (Diverging):** Thinner in middle, diverges parallel light so it appears to come from virtual focus. Power negative. Used for myopia.

**Lens Power: P = 1 / f (f in metres, P in Dioptres D) | Lens Formula: 1/f = 1/v - 1/u | Magnification: M = v/u**

Always convert cm to m first. f=25 cm = 0.25 m, P=1/0.25=+4.00 D. f=-50 cm=-0.50 m, P=-2.00 D. Positive = convex, negative = concave. Stronger lens = shorter focal length = larger power. A +4.00 D lens is stronger than +2.00 D.

> **Worked Examples:** 1) Object 60 cm from convex lens f=20 cm. Using 1/f=1/v+1/u (simplified): 1/20=1/v+1/60, 1/v=1/20-1/60=2/60=1/30, v=30 cm, M=30/60=0.5 (diminished, real, inverted). 2) Object 10 cm from convex lens f=15 cm (inside F): 1/15=1/v+1/10, 1/v=1/15-1/10=-1/30, v=-30 cm (virtual, same side as object), M=-30/10=-3 (magnified, upright) - this is magnifying glass.

## 4.6 Combined Lenses and Lensmaker's Equation

**Combined in Contact: P_total = P1 + P2 | Lensmaker: 1/f = (n - 1)(1/R1 - 1/R2)**

Combined: +2.50 D and -1.00 D = +1.50 D. Bifocal: Distance +1.00 D, addition +2.00 D, near = +3.00 D. Lensmaker shows focal length depends on refractive index and curvatures: Higher n = more powerful, more curved (smaller R) = more powerful. A lens made of high-index plastic (n=1.67) can be thinner than glass (n=1.52) for same power - thinner, lighter, more cosmetic. This is why high-index lenses are popular for high myopes.

## 4.7 Prisms - Deviation and Dispersion

A prism is a triangular block that deviates light towards its base. Deviation angle for small prism: delta = (n-1) A, where A = apex angle. For A=60 deg, n=1.5, delta = 0.5 x 60 = 30 deg. Prism dioptre: 1 PD = deviation of 1 cm at 1 m. Prisms correct squint and diplopia. Base-out helps convergent squint, base-in helps divergent. Image shifts towards apex, light deviates towards base - do not confuse.

**Dispersion:** White light splits into spectrum because n is slightly different for each colour - violet has highest n, bends most, red lowest n, bends least. Rainbow is dispersion + TIR + refraction in water droplets. Chromatic aberration in lenses is dispersion - different colours focus at different points, causing coloured fringes. Achromatic doublet (crown + flint) corrects it.

| Common Mistakes - Geometrical Optics: 1) Measuring angles from surface, not normal. 2) Forgetting frequency does not change on refraction. 3) Thinking TIR can happen air to glass. 4) Forgetting to convert cm to m for P=1/f. 5) Confusing real (projectable) and virtual (not projectable). |
| --- |
| Quick Check 4: Light from water (n=1.33) to air at 50 deg - does TIR occur? (C=48.8 deg, so yes). Lens f=-25 cm - find power. Two lenses +3.00 D and -1.50 D - find combined. Why does a prism split white light? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|5')::uuid, 'PHY 104', 5, 'Physical Optics - Interference, Diffraction & Polarisation', $nt$## 5.1 From Rays to Waves - Why We Need Physical Optics

Geometrical optics treats light as rays and explains mirrors, lenses, prisms. But it cannot explain why light through two slits creates bright and dark bands, why a soap bubble is colourful, why light bends around corners, or why polarised sunglasses reduce glare. For those, we need physical optics - light as a wave. When light is a wave, it can interfere, diffract, and polarise. These prove light is a wave.

## 5.2 Interference - When Waves Meet

Interference is superposition of two waves. **Coherent** waves have same frequency and constant phase difference (they stay in step). Incoherent waves (like two different bulbs) have random phase, so interference averages out and we see uniform light. To get clear interference, we need coherent sources - e.g. light through two slits from same source, or laser (which is coherent).

**Constructive Interference:** Crest + Crest = bigger crest, bright fringe. Path difference = m lambda (m=0,1,2...), i.e. 0, lambda, 2lambda... Waves arrive in phase.

**Destructive Interference:** Crest + Trough = cancel, dark fringe. Path difference = (m + 1/2) lambda, i.e. lambda/2, 3lambda/2... Waves arrive out of phase.

Think of two water ripples meeting - where crests meet, water is higher (bright), where crest meets trough, water is flat (dark). Light does same, but we see bright/dark bands.

## 5.3 Young's Double Slit Experiment - The Proof Light is a Wave

In 1801, Thomas Young shone light through two close slits and saw bright and dark fringes on a screen - proof light is a wave (particles would give two bright patches, not fringes). Slits act as two coherent sources. Light from each slit travels different distances to screen - path difference determines bright/dark.

**Fringe Spacing: y = lambda L / d | Bright Fringe: d sin theta = m lambda | Dark Fringe: d sin theta = (m + 1/2) lambda**

Where d = slit separation, L = distance to screen, y = distance between successive bright fringes, lambda = wavelength. If you measure y, L, d, you can calculate lambda - this is how wavelength of light was first measured.

> **Worked Example:** d=0.20 mm = 0.20 x 10^-3 m, L=1.50 m, lambda=600 nm = 600 x 10^-9 m. y = (600 x 10^-9 x 1.50) / (0.20 x 10^-3) = 4.5 x 10^-3 m = 4.5 mm. Fringes are 4.5 mm apart. If lambda increases (red vs blue), y increases - red fringes are wider apart than blue.

## 5.4 Thin Film Interference - Soap Bubbles, Oil Slicks, Lens Coatings

When light reflects off thin film (soap bubble, oil on water), light reflects from top surface and bottom surface. The two reflected waves interfere. Path difference depends on film thickness and wavelength. For some wavelengths, interference is constructive (that colour appears bright), for others destructive (that colour disappears). As film thickness varies, different colours appear - that is why soap bubble shows rainbow colours, oil on water shows colours.

**Anti-Reflection Coating - Crucial for Optometry:** Spectacle lenses are coated with thin film of thickness lambda/4 (quarter wavelength). Light reflecting from top of coating and bottom of coating have path difference lambda/2, so they cancel (destructive). Result: Less reflection, more transmission, less glare, clearer vision. That is why coated lenses look purple/green and reduce reflections. Without coating, glass reflects about 4% per surface, 8% total - with coating, <1%. This is why modern lenses are coated. The same principle is used in camera lenses, binoculars, and OCT.

**Newton's Rings:** When a convex lens is placed on flat glass, air film between them creates concentric bright/dark rings due to thin film interference. Used to test lens surface quality - if rings are perfect circles, lens is perfect.

## 5.5 Diffraction - Bending Around Corners

Diffraction is bending/spreading of waves around edges and through small openings. Sound diffracts around corners - you can hear someone around a corner even if you cannot see them. Light also diffracts, but because wavelength is very small (500 nm), diffraction is small and we need small openings to see it. Diffraction is more when opening is close to wavelength size. A wide opening gives little diffraction (light goes straight), a narrow opening gives large diffraction (light spreads).

**Single Slit Minima: a sin theta = m lambda where a = slit width | Diffraction Grating: d sin theta = m lambda**

Single slit: Central bright fringe is widest, with dark fringes on sides. Narrower slit = wider central fringe (more spreading). **Diffraction Grating:** Many slits (e.g. 500 lines/mm) - produces sharp bright fringes, used to separate colours precisely in spectrometers. Grating equation is same as double slit but with many slits, fringes are sharper.

**Diffraction in the Eye:** Pupil acts as aperture. Small pupil = more diffraction = slightly blurred but greater depth of focus (like pinhole). Large pupil = less diffraction but more aberrations (spherical, chromatic). The diffraction limit sets maximum visual acuity - even with perfect optics, light through pupil creates Airy disc (central bright spot with rings) on retina, limiting resolution to about 1 minute of arc. This is why 6/6 is normal - it is close to diffraction limit.

## 5.6 Polarisation - Light Vibrating in One Plane

Ordinary light vibrates in all directions perpendicular to travel - imagine a rope shaken in all directions. **Polarised light** vibrates in one plane only - rope shaken only up-down. Light is transverse, so it can be polarised. Sound is longitudinal, so it cannot be polarised - this is another proof light is transverse.

**Methods of Polarisation:**

1. Polaroid filter - absorbs one direction, transmits perpendicular.
2. Reflection - at Brewster's angle, reflected light is fully polarised.
3. Scattering - blue sky light is partially polarised (why sky looks darker through polarised sunglasses).
4. Double refraction (calcite crystal splits light into two polarised rays).

**Brewster's Law: tan theta_B = n2 / n1 | Malus Law: I = I0 cos^2 theta**

Malus Law: If polarised light of intensity I0 passes through polariser at angle theta to its vibration, transmitted intensity I = I0 cos^2 theta. If theta=0 (aligned), I=I0 (all passes). If theta=90 deg (crossed), I=0 (none passes). This is how polarised sunglasses and 3D glasses work - two crossed polarisers block light.

**Uses in Optometry:** Polarised sunglasses reduce glare from water, road, snow - glare is mostly horizontally polarised reflected light, so vertical polariser blocks it. 3D glasses use polarisation to send different images to each eye. Stress analysis: Plastic under stress shows coloured patterns in polarised light - used to test lens quality. Some instruments use polarisation to reduce reflections from cornea.

| Common Mistakes - Physical Optics: 1) Confusing interference (two waves) and diffraction (one wave through opening). 2) Forgetting coherent sources are needed for interference. 3) Thinking polarisation proves light is longitudinal (it proves transverse). 4) Using y = lambda L / d for single slit (that is for double slit). |
| --- |
| Quick Check 5: Why does a soap bubble show colours? Why do polarised sunglasses reduce glare? If slit separation doubles, what happens to fringe spacing? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|6')::uuid, 'PHY 104', 6, 'Optical Instruments - Microscope, Telescope, Camera', $nt$## 6.1 Magnifying Glass - Simple Microscope

A magnifying glass is a short focal length convex lens. You place object inside focal length (u < f), so it forms virtual, magnified, upright image on same side as object. You hold it close to eye, object close to lens. Angular magnification (how much bigger it looks compared to naked eye at near point 25 cm):

**M = 1 + D / f (image at near point) | M = D / f (image at infinity) D = 25 cm**

If f=5 cm, M=1+25/5=6x. Shorter f = higher magnification. Used as hand magnifier for low vision, for examining skin, for reading small print. Limit: If f is too short, lens is very curved, aberrations increase, field of view is small, you must hold very close.

## 6.2 Compound Microscope

Compound microscope has two lenses: Objective (close to object, short f, e.g. 4 mm) forms real, inverted, magnified image inside tube. Eyepiece (close to eye, acts as magnifier) magnifies that image further. Total magnification = Objective x Eyepiece.

**M_total = Mo x Me | Mo = -v / u (objective) | Me = 1 + D / fe (eyepiece)**

Example: Objective 40x, Eyepiece 10x, Total 400x. You see bacteria, cells, etc. In optometry, **slit lamp biomicroscope** is a compound microscope with a slit of light - it magnifies cornea, iris, lens, retina 10x to 40x, allowing you to see cells, flare, cataract, etc. It is the most important instrument in optometry. The slit of light creates an optical section - like cutting the eye with light.

## 6.3 Telescope - For Distant Objects

Telescope magnifies distant objects (stars, birds). **Astronomical Telescope:** Objective with long f (e.g. 100 cm) forms real image, eyepiece magnifies it. M = -fo / fe. Image is inverted (okay for stars). Example: fo=100 cm, fe=2 cm, M=-50x. **Galilean Telescope:** Objective convex, eyepiece concave, image is erect (upright). Used in opera glasses, low-vision telescopes, surgical loupes. M = fo / fe (positive). Galilean is shorter, but field of view is smaller.

In low vision, telescopes are prescribed as bioptic - small telescope mounted on spectacle lens, patient looks through it for distance (e.g. to see bus number), then looks below it for near. This is a real clinical use of PHY 104.

## 6.4 Camera - The Eye Analogy

Camera and eye are analogous: Lens = eye lens (focuses), Aperture = iris/pupil (controls light), Shutter = eyelid (controls time), Film/Sensor = retina (records image). f-number = f / diameter. Smaller f-number (e.g. f/2) = larger aperture = more light, shallower depth of field (background blurred). Larger f-number (e.g. f/16) = smaller aperture = less light, greater depth of field (everything sharp). This is why your pupil constricts in bright light (small aperture, greater depth of focus) and dilates in dark (large aperture, more light, less depth of focus).

**Depth of Field:** Range of distances that appear sharp. Small aperture (small pupil) = large depth of field. Large aperture = small depth of field. This is why pinhole improves vision in uncorrected refractive error - pinhole increases depth of field, so image is clearer even if not perfectly focused. Pinhole test in clinic: If vision improves with pinhole, problem is refractive (needs glasses). If not, problem is pathological (e.g. cataract, retinal disease).

| Optometry Link - Ch 6: Every instrument you will use is a combination of lenses, prisms, mirrors, and light sources. Slit lamp = microscope + slit, Ophthalmoscope = lens + mirror + light, Retinoscope = light + lens, Phoropter = many lenses + prisms. Understanding instruments is understanding PHY 104. |
| --- |
| Quick Check 6: Microscope objective 10x, eyepiece 10x - find total. Telescope fo=80 cm, fe=4 cm - find M. Why does pinhole improve vision in myopia? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|7')::uuid, 'PHY 104', 7, 'The Human Eye in Full Detail & Visual Optics', $nt$## 7.1 The Eye as an Optical System

The eye is a complex optical system with multiple refracting surfaces: Air -> Cornea (front and back) -> Aqueous -> Lens (front and back) -> Vitreous -> Retina. Total power when relaxed approx +60 D. Cornea provides about +43 D (2/3), lens provides about +19 D (1/3). Why is cornea so powerful? Because change in n from air (1.00) to cornea (1.38) is large (0.38), while change from aqueous (1.33) to lens (1.41) is small (0.08). Power depends on change in n and curvature. Cornea has large change and is curved, so it is powerful.

| Surface | Refractive Index Change | Power approx |
| --- | --- | --- |
| Air to Cornea (front) | 1.00 to 1.38 | +48 D |
| Cornea (back) to Aqueous | 1.38 to 1.33 | -5 D |
| Aqueous to Lens (front) | 1.33 to 1.41 | +5 D |
| Lens (back) to Vitreous | 1.41 to 1.34 | +14 D |
| Total Eye |  | +60 D (approx) |

## 7.2 Accommodation in Detail

Accommodation is change in lens power to focus near objects. When you look far (infinity), ciliary muscle is relaxed, zonules (ligaments holding lens) are taut, lens is pulled flat, thin, power low. When you look near, ciliary muscle contracts, zonules relax, lens becomes more spherical, thicker, more convex, power increases. This is Helmholtz theory (most accepted). Young lens is elastic and changes shape easily. Old lens is harder and less elastic, so accommodation decreases.

Amplitude of accommodation decreases with age: Age 10: ~14 D, Age 20: ~10 D, Age 30: ~7 D, Age 40: ~4.5 D, Age 50: ~2 D, Age 60: ~1 D. Near point recedes: Age 10: 7 cm, Age 20: 10 cm, Age 40: 25 cm, Age 60: 100 cm. This is presbyopia - not a disease, but normal ageing. At age 40, you need reading addition to see at 40 cm comfortably.

**Accommodation Needed to Focus at Distance d: A = 1 / d (in metres) | Example: d=25 cm=0.25 m, A=4 D**

## 7.3 Refractive Errors - Full Clinical Picture

**Myopia:** Parallel light focuses in front of retina. Types: Axial (eye too long, most common, often hereditary, increases in teens), Refractive (cornea/lens too powerful, e.g. keratoconus, cataract). Symptoms: Far blurred, near clear, squinting, headache. Correction: Concave lens, power negative. Far point is finite: Far point = 1 / |Power|. For -2.00 D, far point = 0.50 m. Patient sees clearly only up to 50 cm without glasses. High myopia (> -6.00 D) risks retinal detachment, myopic maculopathy - need regular fundus exam.

**Hyperopia:** Parallel light focuses behind retina. Types: Axial (eye too short), Refractive (lens too weak, e.g. after cataract surgery without implant). Young hyperopes can accommodate to compensate, so they may see 6/6 but get eye strain, headache, convergent squint (accommodative esotropia) because accommodation is linked to convergence. Correction: Convex lens, positive.

Latent hyperopia is hidden by accommodation, manifest is what you measure, total = latent + manifest. Cycloplegic refraction (paralysing ciliary muscle with drops) reveals total hyperopia in children.

**Astigmatism:** Different power in different meridians. Cornea is like rugby ball, not football. Regular astigmatism: Meridians are perpendicular (e.g. 90 and 180 deg), corrected with cylindrical lens. Irregular astigmatism: Meridians not perpendicular, due to keratoconus, corneal scar, surgery - corrected with rigid contact lens, not spectacles. Symptoms: Blurred at all distances, distorted letters, tilting head, eye strain. Prescription: Sphere / Cylinder x Axis. Example: -1.00 / -0.50 x 180 means sphere -1.00 D in all meridians, plus cylinder -0.50 D at axis 180, so total power is -1.00 D at 180, -1.50 D at 90.

**Presbyopia:** Loss of accommodation with age. Not an error, but normal. Correction: Reading glasses (single vision for near), Bifocals (distance top, near bottom, line visible), Trifocals (distance, intermediate, near), Progressives (gradual change, no line, but peripheral distortion). Addition increases with age: Age 40: +1.00 D, Age 45: +1.50 D, Age 50: +2.00 D, Age 55: +2.50 D, Age 60+: +3.00 D.

## 7.4 Visual Acuity, Contrast, Colour

**Visual Acuity:** Sharpness, measured with Snellen chart at 6 m. 6/6 = normal, 6/12 = sees at 6 m what normal sees at 12 m (half), 6/60 = legal blindness in many countries. Minimum angle of resolution (MAR) for 6/6 is 1 minute of arc. LogMAR chart is more accurate - each line is 0.1 log unit. **Contrast Sensitivity:** Ability to see faint objects, not just sharp. Important for night driving, cataract. **Colour Vision:** Three cone types: L (red, 564 nm), M (green, 534 nm), S (blue, 420 nm). Red-green colour blindness is X-linked, 8% of males, 0.5% of females. Ishihara plates use pseudoisochromatic dots - numbers visible only if colour vision normal.

## 7.5 Binocular Vision and Strabismus

Two eyes work together to give single vision and depth perception (stereopsis). **Convergence:** Eyes turn inwards to focus near. **Accommodation-Convergence Link:** When you accommodate, you also converge (AC/A ratio). If AC/A is high, hyperope accommodating a lot will over-converge and develop esotropia (eye turns in). **Strabismus (Squint):** Eyes misaligned. Esotropia (in), Exotropia (out), Hypertropia (up). Correction: Glasses, prisms, surgery, patching (for amblyopia). **Amblyopia (Lazy Eye):** Brain suppresses image from one eye due to strabismus or high refractive error in childhood, vision does not develop. Must be treated before age 7-8, otherwise permanent. This is why children's vision screening is vital.

| Exam Diagram - Must Draw: Myopia: Parallel rays focus in front of retina, concave lens diverges rays to focus on retina. Hyperopia: Parallel rays focus behind retina, convex lens converges rays to focus on retina. Astigmatism: Two focal lines. Label cornea, lens, retina, focal point, lens. |
| --- |
| Quick Check 7: A -3.00 D myope - what is far point? Why does hyperopic child develop squint? What is presbyopia and when does it start? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|8')::uuid, 'PHY 104', 8, 'Electricity, Electric Field, Capacitance & Magnetism', $nt$## 8.1 Electric Charge and Coulomb's Law

Charge is a fundamental property. Protons positive, electrons negative. Like charges repel, unlike attract. Charge is conserved (cannot be created/destroyed, only transferred) and quantised (q = n e, e = 1.6 x 10^-19 C, smallest charge). When you rub a balloon on hair, electrons transfer, balloon becomes negative, hair positive - static electricity.

**Coulomb's Law: F = k q1 q2 / r^2 where k = 9 x 10^9 Nm^2/C^2**

Force is proportional to product of charges, inversely proportional to square of distance. Double distance, force becomes 1/4. Double one charge, force doubles. This is similar to Newton's gravitation (F = G m1 m2 / r^2) but electric force is much stronger and can be repulsive or attractive.

> **Worked Example:** Two charges 2 microC and 3 microC, 0.1 m apart. F = 9x10^9 x (2x10^-6 x 3x10^-6) / (0.1^2) = 9x10^9 x 6x10^-12 / 0.01 = 5.4 N. Attractive if opposite signs, repulsive if same.

## 8.2 Electric Field - The Region Around a Charge

A charge creates an electric field around it - a region where another charge would feel force. Field is vector, direction is direction a positive test charge would move. Field lines go out of positive, into negative. Where lines are closer, field is stronger. Field is like gravitational field, but for charges.

**Electric Field: E = F / q | For point charge: E = k q / r^2 Unit: N/C or V/m**

Example: Charge 1 microC, distance 0.1 m. E = 9x10^9 x 1x10^-6 / 0.01 = 900,000 N/C. Very strong near charge, weak far away (inverse square).

## 8.3 Electric Potential and Potential Difference

**Electric Potential (V)** is energy per unit charge at a point. V = W / q. Unit: Volt (V). 1 Volt = 1 Joule per Coulomb. **Potential Difference** is difference in potential between two points - it is what drives current. Battery 12 V means it gives 12 J to each Coulomb of charge. For point charge: V = k q / r. Potential is scalar (no direction), field is vector. Field is gradient of potential: E = - delta V / delta x (field points from high to low potential).

## 8.4 Capacitance - Storing Charge

**Capacitance: C = Q / V Unit: Farad (F) | Energy Stored: U = (1/2) C V^2 | Parallel Plate: C = epsilon0 A / d**

Capacitor is two conductors separated by insulator (dielectric). It stores charge. Larger area, smaller separation, higher dielectric constant = larger capacitance. Uses: Camera flash (stores charge, releases quickly for flash), defibrillator (stores charge, releases to heart), power supply smoothing (reduces ripple), tuning circuits. In the eye, cell membrane acts as capacitor - it stores charge across membrane, potential about -70 mV inside vs outside. This is the basis of nerve impulses and ERG.

## 8.5 Current, Resistance, Circuits - Deeper

Current I = Q / t. Resistance R = rho L / A, rho = resistivity. Copper rho = 1.7 x 10^-8 ohm m (good conductor), glass rho = 10^12 (insulator). Temperature increases resistance for metals (atoms vibrate more, electrons collide more), decreases for semiconductors. **Electromotive Force (EMF)** is energy per charge supplied by battery, not a force despite name. Terminal voltage is less than EMF because of internal resistance: V = EMF - I r, where r = internal resistance.

## 8.6 Magnetic Field and Electromagnetic Induction

A moving charge / current creates magnetic field. Field around straight wire is circles around wire (right-hand grip rule). Field inside solenoid is uniform, like bar magnet. Force on moving charge: F = q v B sin theta. If charge moves parallel to field (theta=0), F=0. If perpendicular (theta=90), F=max. This force is used in cathode ray tube, mass spectrometer, and in MRI to manipulate protons.

**Electromagnetic Induction:** Changing magnetic flux through coil induces EMF. Faraday's Law: EMF = - N d(phi)/dt, where phi = B A cos theta (flux), N = turns. Negative sign is Lenz's Law - induced current opposes change that caused it. This is how generators work (coil rotates in magnetic field, flux changes, EMF induced), transformers work (changing current in primary creates changing flux, induces EMF in secondary), and induction cookers work.

**Transformer: Vp / Vs = Np / Ns = Is / Ip | Power in = Power out (ideal)**

Step-up transformer: Ns > Np, Vs > Vp, Is < Ip. Used to transmit power at high voltage (low current, less loss). Step-down: Ns < Np, Vs < Vp, used in phone chargers, ophthalmic instruments (230 V to 12 V).

| Optometry Link - Ch 8: ERG measures electrical activity of retina - electrodes on cornea measure potentials in microvolts. EOG measures eye movements via corneo-retinal potential (eye is a dipole, cornea positive, retina negative). MRI uses magnetic fields and radio waves to image eye and orbit without radiation. Understanding electricity and magnetism makes these instruments less mysterious. |
| --- |
| Quick Check 8: Two charges 1 microC each, 0.2 m apart - find force. Capacitor 10 microF, voltage 100 V - find charge and energy. Why does transformer not work with DC? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|9')::uuid, 'PHY 104', 9, 'Modern Physics - Photoelectric Effect, Atoms, Spectra', $nt$## 9.1 The End of Classical Physics - Why We Need Modern Physics

Classical physics (Newton, Maxwell) explains most everyday phenomena, but it fails for very small (atoms), very fast (near light speed), and very bright/dark. Two experiments broke classical physics: Blackbody radiation (hot objects emit light in a way classical theory cannot explain) and Photoelectric effect (light ejects electrons in a way wave theory cannot explain). To explain them, Planck and Einstein proposed that energy is quantised - it comes in packets called quanta / photons. This was the birth of quantum physics.

## 9.2 Photons - Light as Particles

**Photon Energy: E = h f = h c / lambda where h = 6.63 x 10^-34 Js (Planck constant), c = 3.0 x 10^8 m/s**

Light is both wave and particle - wave-particle duality. As wave, it has wavelength, frequency, interferes, diffracts. As particle, it has energy E = hf, momentum p = h / lambda, and comes in photons. Higher frequency = higher energy per photon. Violet photon has more energy than red photon. UV photon has enough energy to damage DNA (sunburn), infrared photon has less energy, feels as heat.

> **Worked Example:** Green light lambda=550 nm = 550 x 10^-9 m. f = c / lambda = 3x10^8 / 550x10^-9 = 5.45 x 10^14 Hz. E = h f = 6.63x10^-34 x 5.45x10^14 = 3.61 x 10^-19 J. In eV: 1 eV = 1.6 x 10^-19 J, so E = 3.61/1.6 = 2.26 eV. This is typical photon energy for visible light (2-3 eV). X-ray photon is 10,000 eV, gamma is millions of eV.

## 9.3 Photoelectric Effect - Einstein's Nobel Prize

When light of high enough frequency hits metal, electrons are emitted immediately, even if light is dim. Wave theory predicted: Brighter light = more energy, so electrons should be emitted eventually, and brighter light should give more energetic electrons. Experiment showed: (1) No electrons below threshold frequency, no matter how bright or how long you wait. (2) Above threshold, electrons are emitted immediately, even if dim. (3) Brighter light = more electrons, not more energetic electrons. (4) Higher frequency = more energetic electrons.

Einstein explained: Light comes in photons. One photon ejects one electron. Photon energy must exceed work function (phi, energy needed to remove electron from metal). If photon energy < phi, no electron, no matter how many photons. If photon energy > phi, excess becomes kinetic energy of electron.

**Einstein Equation: h f = phi + KE_max | KE_max = e Vs where Vs = stopping potential**

Work function depends on metal: Caesium 2.1 eV (low, easy to eject), Zinc 4.3 eV, Platinum 5.6 eV. Threshold frequency f0 = phi / h. For caesium, f0 = 2.1 x 1.6x10^-19 / 6.63x10^-34 = 5.07 x 10^14 Hz (green light). For zinc, need UV.

> **Worked Example:** Light f=1.0 x 10^15 Hz, phi=2.0 eV. Photon E = h f = 6.63x10^-34 x 1.0x10^15 = 6.63x10^-19 J = 4.14 eV. KE_max = 4.14 - 2.0 = 2.14 eV. Stopping potential Vs = 2.14 V (since KE = e Vs).

**Uses:** Solar cells (photons eject electrons, create current), photomultiplier tubes (detect faint light), light sensors, automatic doors, camera exposure meters. In the eye, photoreceptors work similarly - photon is absorbed by rhodopsin, triggers chemical change, creates electrical signal. Vision is essentially a photoelectric/ photochemical effect in the retina.

## 9.4 Atomic Structure - Rutherford and Bohr

Rutherford (1911): Atom has tiny positive nucleus (protons + neutrons) with electrons orbiting around, mostly empty space. He discovered this by firing alpha particles at gold foil - most passed through, few bounced back, meaning mass is concentrated in tiny nucleus. Problem: Classical theory says orbiting electron should radiate energy and spiral into nucleus - atom should collapse, but it does not.

Bohr (1913): Electrons are in fixed orbits (energy levels) where they do not radiate. They can jump between levels by absorbing or emitting photon. Energy of photon = difference in levels: E = E2 - E1 = h f. This explains line spectra - each element has unique levels, so unique colours.

**Bohr Energy (Hydrogen): En = -13.6 / n^2 eV n=1,2,3... | Radius: rn = 0.53 x n^2 Angstrom** n=1 is ground state (-13.6 eV, most stable), n=infinity is ionised (0 eV, electron free). When electron jumps from n=3 to n=2, it emits photon E = -1.51 - (-3.40) = 1.89 eV, lambda = hc / E = 656 nm (red, H-alpha line in sun). When electron jumps from n=2 to n=3, it absorbs same photon. This is why hydrogen lamp shows red, blue, violet lines, not continuous rainbow.

## 9.5 Line Spectra and Spectroscopy

Continuous spectrum (rainbow) comes from hot solid/liquid (e.g. sun, bulb). Line spectrum (discrete lines) comes from hot gas (e.g. neon lamp, hydrogen lamp). Each element has unique line spectrum - fingerprint. Spectroscopy identifies elements in stars (sun shows hydrogen, helium lines), in labs, in forensic analysis. In optometry, spectroscopy is used to analyse lens materials, to measure oxygen in blood (pulse oximeter uses red/infrared absorption).

| Common Mistakes - Modern Physics: 1) Thinking brighter light gives more energetic photoelectrons (it gives more electrons, not more energy). 2) Confusing photon energy (E=hf) with wave intensity (number of photons). 3) Forgetting to convert eV to Joules (1 eV = 1.6 x 10^-19 J). |
| --- |
| Quick Check 9: Photon wavelength 400 nm - find energy in eV. Metal work function 2.5 eV, light frequency 8 x 10^14 Hz - are electrons emitted? (Photon E=3.31 eV, yes, KE=0.81 eV) |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|10')::uuid, 'PHY 104', 10, 'X-Rays, Radioactivity, Lasers & Fibre Optics', $nt$## 10.1 X-Rays - High Energy Light

X-rays are electromagnetic waves with wavelength 0.01 to 10 nm, frequency 10^16 to 10^19 Hz, photon energy 100 eV to 100 keV. Produced when high-speed electrons hit metal target in X-ray tube: Electrons accelerated by high voltage (e.g. 100 kV) hit tungsten target, decelerate suddenly, emit X-rays (bremsstrahlung) and knock out inner electrons, causing characteristic X-rays. Properties: Penetrate soft tissue, stopped by bone/metal (high density), ionise atoms, cause fluorescence, affect photographic film, can damage DNA (so use minimal dose, lead apron).

Uses: X-ray of orbit (fracture, foreign body), chest, dental, CT scan (many X-rays from different angles, computer reconstructs 3D image), X-ray diffraction (study crystal structure, e.g. lens proteins, DNA). Safety: ALARA principle - As Low As Reasonably Achievable dose, lead shielding, distance, time.

## 10.2 Radioactivity - Unstable Nuclei

Some nuclei are unstable and decay by emitting radiation to become stable. Three types:

**Alpha (alpha):** Helium nucleus (2 protons + 2 neutrons), heavy, charge +2, low penetration (stopped by paper, skin), high ionisation, dangerous if inhaled/ingested. Example: Uranium-238, Radium-226.

**Beta (beta):** Electron (from neutron turning into proton), light, charge -1, medium penetration (stopped by aluminium, few mm), medium ionisation. Example: Carbon-14, Strontium-90.

**Gamma (gamma):** Electromagnetic wave (photon), no mass, no charge, high penetration (needs thick lead, concrete), low ionisation, travels at light speed. Example: Cobalt-60.

**Half-life: N = N0 (1/2)^(t / T1/2) | Decay Constant: lambda = 0.693 / T1/2**

Half-life is time for half of nuclei to decay. It is constant for each isotope, not affected by temperature, pressure, chemical state. Carbon-14 half-life 5730 years (used for dating fossils), Iodine-131 half-life 8 days (treat thyroid), Cobalt-60 half-life 5.3 years (treat cancer). Example: 80 g of isotope, T1/2=6 hours, after 18 hours (3 half-lives), remaining = 80 x (1/2)^3 = 10 g.

Uses in Medicine: Radioactive tracers (e.g. Technetium-99m to image organs), brachytherapy (radioactive seeds placed in eye tumour to kill cancer), sterilisation (gamma rays kill bacteria on instruments), dating, smoke detectors (Americium-241).

## 10.3 Lasers - The Most Useful Light for Optometry

Laser = LIGHT Amplification by Stimulated Emission of Radiation. Ordinary light (bulb) is incoherent (waves out of phase), polychromatic (many colours), divergent (spreads). Laser light is: **Monochromatic** (one colour, one wavelength), **Coherent** (waves in phase, all peaks together), **Collimated** (parallel, does not spread, can travel far), **High intensity** (energy concentrated in small beam).

How laser works: (1) Pumping: Energy (electric, light) excites atoms to higher level. (2) Population Inversion: More atoms in excited state than ground state (opposite of normal). (3) Stimulated Emission: A photon triggers excited atom to emit another photon identical (same wavelength, phase, direction) - one photon becomes two, two become four, chain reaction. (4) Optical Cavity: Two mirrors reflect photons back and forth, amplifying, one mirror is partially transparent, laser beam exits.

Types and Uses in Optometry - You Must Know These:

**Excimer Laser (UV, 193 nm):** LASIK / PRK - reshapes cornea by ablating (removing) tissue with high precision (0.25 micron per pulse), no heat damage. Corrects myopia, hyperopia, astigmatism.

**Nd:YAG Laser (1064 nm, Infrared):** Posterior capsulotomy - makes opening in cloudy capsule after cataract surgery, Iridotomy - makes hole in iris for angle-closure glaucoma, to let aqueous flow.

**Argon / Diode Laser (514 nm Green, 810 nm Infrared):** Retinal photocoagulation - burns leaking blood vessels in diabetic retinopathy, seals retinal tears, treats macular oedema.

**Femtosecond Laser (Infrared, ultra-short pulses):** Bladeless LASIK (makes corneal flap), cataract surgery (makes incisions, fragments lens). Most precise.

**He-Ne Laser (632.8 nm Red):** Alignment, biometry, low-level therapy.

**Laser Safety:** Classes 1 (safe) to 4 (most dangerous, can burn skin/eye, cause fire). Never look directly into laser, even low power. Wear protective goggles with correct wavelength. Warning signs, controlled area, trained operator only. In clinic, laser is used in a dark room with patient fixating, surgeon uses slit lamp delivery system.

## 10.4 Fibre Optics - Light Guided by TIR

An optical fibre is a thin glass/plastic strand (diameter ~ human hair) that guides light by total internal reflection. Structure: Core (high n, e.g. 1.52, where light travels), Cladding (low n, e.g. 1.48, reflects light back into core), Coating (protective plastic). Light enters core at angle less than acceptance angle, then bounces inside by TIR, with almost no loss, even if fibre is bent (if bend is not too sharp).

**Numerical Aperture: NA = sqrt(n_core^2 - n_cladding^2) | Acceptance Angle: sin theta_max = NA**

NA measures light-gathering ability. Higher NA = larger acceptance angle = more light can enter. Typical NA 0.2-0.4. Uses: Endoscopes (see inside body, e.g. nasoendoscopy), fibre optic illumination in slit lamp and ophthalmoscope, OCT (Optical Coherence Tomography), internet (fibre optic cables carry data at light speed, no interference, no loss over long distance).

**OCT - The Most Important Modern Instrument:** Optical Coherence Tomography uses low-coherence light interference (like Michelson interferometer) to make cross-section images of retina, like ultrasound but with light. It can see layers of retina (10 layers), measure retinal thickness, detect glaucoma (nerve fibre layer thinning), macular oedema, macular holes. It is non-invasive, fast (seconds), no radiation. It is based on interference - Chapter 5 in action. Every optometrist must understand OCT.

| Optometry Link - Ch 10: Lasers and OCT are the future of optometry. A patient with diabetic retinopathy will have laser treatment to save vision. A patient with glaucoma will have OCT to monitor nerve damage. Understanding lasers and fibre optics is understanding modern eye care. |
| --- |
| Quick Check 10: Which laser is used for LASIK? Which for posterior capsulotomy? What is half-life? A sample 100 g, T1/2=10 days, after 30 days how much remains? (12.5 g) |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 104|11')::uuid, 'PHY 104', 11, 'Final Revision - Formula Master Sheet, Exam Strategy & 60 Practice Questions', $nt$## 11.1 Formula Master Sheet - Memorise These

SHM: a = -omega^2 x | T = 2pi sqrt(m/k) | T = 2pi sqrt(L/g) | omega = 2pi f Waves: v = f lambda | T = 1/f | Beats = |f1 - f2| | Doppler: f' = f v/(v -/+ vs)

Interference: y = lambda L / d | d sin theta = m lambda (bright) | d sin theta = (m+1/2) lambda (dark)

Diffraction: a sin theta = m lambda | Grating: d sin theta = m lambda

Refraction: n = c/v | n1 sin i = n2 sin r | sin C = 1/n | n = Real/Apparent

Lenses: P = 1/f (f in m) | P total = P1+P2 | Prism: delta = (n-1)A | M = v/u

Microscope: M = Mo x Me | Telescope: M = -fo/fe | Magnifier: M = 1 + D/f

Electricity: F = k q1 q2 / r^2 | E = k q / r^2 | V = k q / r | C = Q/V | U = 1/2 C V^2 Modern: E = h f = h c / lambda | h f = phi + KE_max | En = -13.6 / n^2 eV | N = N0 (1/2)^(t/T1/2)

Fibre: NA = sqrt(n_core^2 - n_clad^2) | sin theta_max = NA

## 11.2 Exam Strategy

**Formula first:** Write formula, substitute, answer with unit. Method marks even if arithmetic wrong.

**Convert units:** nm to m (x10^-9), mm to m (x10^-3), cm to m (x10^-2). Write conversion.

**Draw diagrams:** Ray diagrams for lenses, interference setup, laser cavity, fibre - diagrams earn marks.

**Explain clinical use:** For every instrument, state what it does in eye clinic - examiners love optometry links.

**Check:** Does answer make sense? Lens power 400 D impossible, fringe spacing 4.5 mm plausible, photon energy 2-3 eV for visible plausible.

**Time:** 2-hour exam, 5 questions = 24 min each. Do easiest first.

## 11.3 60 Practice Questions

Section A - SHM & Waves (Q1-15):

1. Define SHM.
2. Pendulum L=0.64 m, g=10, find T.
3. Mass 0.2 kg, k=80 N/m, find T.
4. Define amplitude, period, frequency.
5. At which point is velocity max in SHM?
6. Define wave, transverse vs longitudinal.
7. Wave f=200 Hz, lambda=1.7 m, find v.
8. Why does frequency not change on refraction?
9. Define resonance, give example.
10. Define beats, two forks 256 and 260 Hz, find beat frequency.
11. Define Doppler effect.
12. Define stationary wave, nodes, antinodes.
13. Open pipe L=0.85 m, v=340, find fundamental f.
14. What is ultrasound? Use in optometry.
15. Why does sound travel faster in steel than air?

Section B - Geometrical Optics (Q16-30):

16. State laws of reflection.
17. Define refractive index.
18. Snell's law: air to glass, i=60 deg, n=1.5, find r.
19. Define critical angle, find for glass.
20. State conditions for TIR.
21. Define lens power, f=20 cm, find P.
22. Two lenses +3.00 and -1.00, find total.

23. Draw myopia and correction.
24. Draw hyperopia and correction.
25. Define astigmatism, correction.
26. What is prism dioptre?
27. What is dispersion?
28. Define accommodation, presbyopia.
29. Object 30 cm from concave mirror f=10 cm, find v, M.
30. Real depth 10 cm in water, find apparent.

Section C - Physical Optics (Q31-45):

31. Define interference, constructive vs destructive.
32. Young's double slit: d=0.2 mm, L=1.5 m, lambda=600 nm, find fringe spacing.
33. What is thin film interference?
34. How does anti-reflection coating work?
35. Define diffraction.
36. Single slit a=0.1 mm, lambda=500 nm, find first minima angle.
37. Define polarisation, can sound be polarised? Why?

38. State Malus law.
39. State Brewster's law.
40. Why do polarised sunglasses reduce glare?
41. Define grating.
42. Why does soap bubble show colours?
43. What is Airy disc?
44. How does pupil size affect diffraction?
45. Define coherent sources.

Section D - Instruments, Electricity & Modern (Q46-60):

46. Microscope objective 40x, eyepiece 10x, find total.
47. Telescope fo=80 cm, fe=4 cm, find M.
48. Define visual acuity, 6/6 meaning.
49. State Coulomb's law.
50. Capacitor 10 microF, 100 V, find charge.
51. State Faraday's law.
52. Define photon energy, find for lambda=500 nm.
53. Photoelectric: phi=2.0 eV, f=1x10^15 Hz, find KE_max.

54. Define half-life, 80 g, T1/2=6 h, after 18 h, find remaining.
55. Name 3 types of radiation, penetration.
56. Which laser for LASIK? For capsulotomy?
57. What is fibre optics? NA formula.
58. What is OCT? How does it work?
59. Why is laser light coherent?
60. Explain why eye is optical instrument.

**You have finished the long note. Now go and practise. Physics rewards those who practise, not those who only read.**

Prepared for Optometry Students - PHY 104 Long Detailed Note$nt$, true) on conflict (id) do nothing;
-- PHY 107
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|1')::uuid, 'PHY 107', 1, 'The Physics Laboratory - Safety, Attitude & Report Writing', $nt$## 1.1 What is Practical Physics?

Practical physics is physics done with apparatus, not just on paper. Theory tells you T = 2 pi sqrt(L/g). Practical tells you: Can you actually measure L correctly? Can you time 20 oscillations without reaction error? Can you plot T^2 against L and get g = 9.81? If theory and practical disagree, either your measurement is wrong or your theory is incomplete - and in PHY 107, it is almost always your measurement. Learning to measure carefully is learning to be a scientist.

In a real lab, you are not just following instructions like cooking. You are investigating. You must think: What am I measuring? What am I keeping constant? What could go wrong? How can I reduce error? What does my graph tell me? This thinking is exactly what you will do in clinic: A patient says 'I cannot see far.' You measure, you test, you interpret, you prescribe. PHY 107 is training for that.

## 1.2 Lab Safety - Non-Negotiable Rules

**Come prepared:** Read the experiment before lab. Know aim, theory, apparatus, formula. Students who come unprepared waste 30 minutes asking what to do and never finish.

**Handle lenses, prisms, glass with care:** They break easily and are expensive. Wipe lenses with soft cloth only, never with fingers (oil from fingers stains lens). Hold lens by edge, not by surface.

**Electricity:** Switch off before changing connections. Never touch bare wires when circuit is live. Check polarity - ammeter in series, voltmeter in parallel. If meter deflects backwards, switch off and reverse connections.

**Heat:** Do not touch hot water bath, heater, steam, or Bunsen burner. Use tongs, gloves. Keep hair and loose clothes away from flame.

**Eye safety:** Never look directly into laser, bright lamp, or UV source. Wear goggles when told. Never point laser at anyone.

**Record at once:** Write readings in lab, in pen, in a table. Never write on scrap paper and copy later - you will lose or misread. Never cook results - if your value is off, write it honestly, explain possible error. Examiners respect honesty.

**Clean up:** Return apparatus, switch off, clean bench, wash hands. Leave lab as you found it.

## 1.3 Attitude That Gets High Marks

Examiners watch more than your result. They watch: Are you systematic? Do you repeat readings? Do you check zero error? Do you plot graph neatly? Do you write units? A student with slightly wrong result but neat table, correct graph, good precautions will score higher than a student with correct result but messy work. In PHY 107, method is more important than answer.

Work in pairs, but each person must take readings. Do not let one person do everything while the other copies. In viva, examiner will ask YOU, not your partner. If you did not do the experiment, you will not be able to answer.

## 1.4 The Lab Report - What Examiners Mark

Every report must have: Title, Aim, Apparatus, Theory, Procedure, Table of Results, Graph, Calculations, Precautions, Conclusion. We will show a full sample in Chapter 14. For now, remember: Theory must include formula and how you will use it (e.g. 'We will plot T^2 vs L, slope = 4 pi^2 / g, so g = 4 pi^2 / slope'). Procedure must be in past tense, numbered, and detailed enough that someone else could repeat it. Table must have units in header, not in every cell. Graph must be on graph paper, labelled, with best-fit line. Calculations must show one sample calculation fully, then final result. Precautions must be specific to that experiment, not generic 'I was careful.' Conclusion must state result, compare with standard value, calculate % error, and say if aim was achieved.

| Golden Rule: In PHY 107, your result is only as good as your readings. A neat table + correct graph = high marks even if your value is slightly off. A messy table + no graph = low marks even if your value is correct. |
| --- |
| Quick Check 1: List 5 lab safety rules. Why must you record readings at once in pen? What are the 10 sections of a lab report? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|2')::uuid, 'PHY 107', 2, 'Measurements & Measuring Instruments in Full Detail', $nt$## 2.1 What is Measurement?

Measurement is comparing a quantity with a standard unit. When you say length is 12.3 cm, you mean it is 12.3 times the standard centimetre. Every measurement has three parts: value, unit, and precision (how precise your instrument is). Writing '12.3' without 'cm' is incomplete. Writing '12.345 cm' from a metre rule is wrong because metre rule cannot measure to 0.001 cm - it can only measure to 0.1 cm. Always record to the precision of your instrument - not more, not less.

## 2.2 The Metre Rule

A metre rule measures length up to 100 cm, with least count 0.1 cm (1 mm). To use it: Place zero at one end of object, eye directly above the other end (avoid parallax), read to nearest mm. For a pendulum, measure from pivot to centre of bob, not to top of bob - this is a common mistake. For a wire, measure original length before loading. Always check if zero is worn - if zero end is damaged, start from 1 cm mark and subtract.

## 2.3 Vernier Caliper - In Full Detail

A vernier caliper measures length, external diameter, internal diameter, and depth, with precision 0.01 cm or 0.02 mm, better than metre rule. It has: Main scale (fixed, in cm/mm), Vernier scale (sliding, with divisions slightly smaller than main), Outside jaws (for external), Inside jaws (for internal), Depth rod (for depth), Locking screw.

**How it works:** Main scale has 1 mm divisions. Vernier has 10 divisions that cover 9 mm, so each vernier division = 0.9 mm. Difference = 1.0 - 0.9 = 0.1 mm = least count. When jaws close, zero of vernier coincides with zero of main. When you measure an object, vernier zero moves past main scale reading. You find which vernier division coincides with a main division - that tells you the fraction.

**Vernier Reading = Main Scale Reading (before vernier zero) + (Vernier division coinciding x Least Count) - Zero Error**

> **Worked Example:** Main scale reading before vernier zero = 2.30 cm. Vernier division coinciding = 5. Least count = 0.01 cm. Reading = 2.30 + 5 x 0.01 = 2.35 cm. If zero error is +0.02 cm (vernier zero is to right of main zero when closed), corrected reading = 2.35 - 0.02 = 2.33 cm. If zero error is -0.02 cm, corrected = 2.35 - (-0.02) = 2.37 cm. Always check zero error first - close jaws, see if vernier zero aligns with main zero. If not, note error and correct all readings.

> **Common Mistakes:** Reading main scale after vernier zero instead of before, forgetting to multiply by least count, forgetting zero error, pressing jaws too tight (compresses object), not locking screw before reading (jaws move).

## 2.4 Micrometer Screw Gauge - In Full Detail

A micrometer measures very small lengths - diameter of wire, thickness of paper, lens thickness - with precision 0.01 mm, ten times better than vernier. It has: Anvil (fixed), Spindle (moves), Sleeve (main scale, 0.5 mm divisions), Thimble (circular scale, 50 divisions), Ratchet (ensures same pressure), Lock.

**How it works:** One full turn of thimble moves spindle by 0.5 mm (pitch). Thimble has 50 divisions, so each division = 0.5 / 50 = 0.01 mm = least count. Reading = Sleeve reading + (Thimble division x least count). Sleeve reading is the last visible 0.5 mm mark before thimble edge.

**Micrometer Reading = Sleeve Reading + (Thimble division coinciding x 0.01 mm) - Zero Error**

> **Worked Example:** Sleeve shows 4.5 mm (4 mm + 0.5 mm). Thimble division coinciding with sleeve line = 23. Reading = 4.5 + 23 x 0.01 = 4.73 mm. If zero error is +0.03 mm (thimble zero is below sleeve line when closed), corrected = 4.73 - 0.03 = 4.70 mm.

**Precautions:** Always use ratchet - turn until it clicks, then stop. Do not force - you will damage screw and compress object. Measure diameter at several points along wire and average - wire may not be uniform. Check zero error when anvil and spindle meet (with no object). Clean anvil and spindle before use.

## 2.5 Stopwatch, Balance, Thermometer, Measuring Cylinder

**Stopwatch:** Digital: least count 0.01 s, Analog: 0.1 s. Human reaction time is about 0.2 s - that is why we time 20 oscillations, not 1, to reduce reaction error. Start/stop at same point (e.g. centre) for consistency. Use split timing if needed.

**Balance:** Beam balance: compare mass with standard masses, least count 0.01 g. Digital balance: direct reading, least count 0.01 g or 0.1 g. Always zero balance before use, place object in centre, do not touch with wet hands.

**Thermometer:** Mercury/alcohol: least count 0.5 C or 1 C, digital: 0.1 C. Place bulb in middle of liquid, not touching container, wait for steady reading, read at eye level to avoid parallax, read bottom of meniscus for water, top for mercury.

**Measuring Cylinder:** For volume, least count 1 ml or 2 ml. Place on flat surface, eye level, read bottom of meniscus. For accuracy, use burette (0.1 ml) or pipette.

## 2.6 Other Instruments You Will Meet

**Protractor:** Measures angle to 1 degree. Place centre at vertex, baseline along one ray, read where other ray crosses scale. For optics, use protractor to measure i and r on paper. **Metre Bridge / Potentiometer:** For electricity, see Chapter 13. **Travelling Microscope:** Measures small distances and apparent depth with high precision - it moves on a scale with vernier. **Spherometer:** Measures radius of curvature of lens - important for lens power. It has three legs and a central screw. Formula: R = (l^2 / 6h) + (h/2), where l = distance between legs, h = height (sagitta).

| Optometry Link - Ch 2: Vernier and micrometer are used to measure lens thickness, contact lens diameter, corneal curvature (keratometer principle). Pupil diameter is measured with a ruler (pupillometer) - same principle of careful reading. In clinic, a 0.5 mm error in pupil size matters for contact lens fitting. Learning to measure carefully in PHY 107 is learning to be a safe optometrist. |
| --- |
| Quick Check 2: Vernier: MSR=3.20 cm, coinciding division=7, LC=0.01 cm, zero error=+0.02 cm. Find corrected reading. Micrometer: Sleeve=2.0 mm, thimble=35, find reading. Why do we time 20 oscillations, not 1? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|3')::uuid, 'PHY 107', 3, 'Errors, Accuracy, Precision, Significant Figures & Units', $nt$## 3.1 True Value vs Measured Value

True value is the exact value (e.g. g = 9.81 m/s2). Measured value is what you get in lab (e.g. 9.50). Difference is error. No measurement is perfect - there is always some error due to instrument, method, or human. Your job is to recognise error, reduce it, and report it honestly. A good physicist does not claim 'my value is exactly 9.81' - they claim 'my value is 9.75 +/- 0.05, which is within 0.6% of true value.' That is honest and scientific.

## 3.2 Systematic vs Random Errors - Explained with Examples

**Systematic Error:** Same direction every time, consistent. Causes: Zero error (instrument does not read zero when it should), faulty calibration (scale is wrong), parallax (reading from angle), wrong method (measuring pendulum length to top of bob instead of centre). Systematic errors push all readings the same way - e.g. all readings 0.02 cm too high. They can be corrected if you identify them - e.g. subtract zero error. Example: A balance that always reads 0.5 g too high - every measurement is 0.5 g too high, but you can correct by subtracting 0.5.

**Random Error:** Varies in direction, sometimes high, sometimes low. Causes: Human reaction time (sometimes you stop early, sometimes late), vibration, fluctuating temperature, air currents. Random errors cannot be corrected for single reading, but can be reduced by repeating and averaging. Example: Timing pendulum: 20.1 s, 20.3 s, 19.9 s, 20.2 s - average = 20.125 s is more reliable than any single reading. The more repeats, the better the average.

**Parallax Error:** Reading from an angle, not straight. Example: Reading a metre rule from side, reading a thermometer from above, reading a voltmeter from side. Always place eye directly above pointer / meniscus. For liquids, read bottom of meniscus at eye level. For a pointer on a scale (e.g.

spring extension), use a mirror behind pointer - when pointer and its image coincide, eye is directly in line, no parallax.

## 3.3 Accuracy vs Precision - The Target Analogy

Imagine shooting at a target. **Accuracy** means how close to bullseye (true value). **Precision** means how close shots are to each other, even if far from bullseye. Four cases: (1) Accurate and precise: All shots cluster at bullseye - perfect. (2) Accurate but not precise: Shots scattered around bullseye, average is bullseye, but individual shots are off - average is good. (3) Precise but not accurate: All shots cluster far from bullseye - systematic error, e.g. gun sight is misaligned. (4) Neither: Shots scattered far from bullseye - both errors. In lab, you want both. If you are precise but not accurate, check systematic error (zero error, calibration). If you are accurate but not precise, repeat more times.

## 3.4 Absolute, Relative and Percentage Error

**Absolute Error = |Measured - True| | Relative Error = Absolute Error / True | Percentage Error = Relative Error x 100%**

> **Worked Example:** You measure focal length of lens as 15.2 cm, standard value is 15.0 cm. Absolute error = |15.2 - 15.0| = 0.2 cm. Relative error = 0.2 / 15.0 = 0.0133. Percentage error = 1.33%. This is good - less than 5% is generally acceptable in school lab. If % error is >10%, you likely made a mistake - check method, zero error, parallax.

**Error in Calculated Quantities:** If you calculate g from slope, error in slope causes error in g. If you measure L with 1% error and T with 1% error, T^2 has 2% error (because T is squared), g has about 3% error. This is why we use graphs - graph averages errors and gives more accurate slope than single calculation.

## 3.5 Significant Figures - How Many Digits to Write?

Significant figures are digits that are meaningful - not just placeholders. Rules: (1) All non-zero digits are significant: 2.45 has 3 s.f., 123 has 3 s.f. (2) Zeros between digits are significant: 2.05 has 3 s.f., 1002 has 4 s.f. (3) Trailing zeros after decimal are significant: 2.50 has 3 s.f. (the zero means you measured to 0.01), 2.500 has 4 s.f. (4) Leading zeros are not significant: 0.0045 has 2 s.f. (zeros are placeholders), 0.0450 has 3 s.f. (5) In multiplication/division, answer has same s.f. as least s.f. input: 2.5 (2 s.f.) x 3.45 (3 s.f.) = 8.6 (2 s.f., not 8.625). (6) In addition/subtraction, answer has same decimal places as least decimal input: 12.3 (1 d.p.) + 1.45 (2 d.p.) = 13.8 (1 d.p., not 13.75).

**Why it matters:** Writing 9.812345 m/s2 from a stopwatch that measures to 0.1 s is dishonest - you are claiming precision you do not have. Examiners will penalise you for too many significant figures. Always round to appropriate s.f. - usually 3 s.f. for PHY 107.

## 3.6 Standard Form and Units

**Standard Form:** a x 10^n, where 1 <= a < 10, n is integer. Example: 0.00045 = 4.5 x 10^-4, 4500 = 4.5 x 10^3, 600 nm = 6.0 x 10^-7 m. Standard form makes very large/small numbers manageable and avoids mistakes with zeros. Always use standard form for wavelengths, charges, etc.

**Units:** Always write unit for every reading in table header (e.g. 'L (m)', 'T (s)', 'T^2 (s^2)'), not in every cell. In calculation, include units in each step, and final answer must have unit. A number without unit in physics is meaningless. Common units: Length m, Mass kg, Time s, Force N, Energy J, Power W, Pressure Pa, Frequency Hz, Charge C, Voltage V, Current A, Resistance ohm.

| Common Mistakes - Errors: 1) Confusing accuracy and precision. 2) Forgetting to correct zero error. 3) Writing too many significant figures. 4) Forgetting % error formula. 5) Thinking random error can be corrected by subtracting (it cannot, only by averaging). |
| --- |
| Quick Check 3: You measure g=9.50, true=9.81. Find % error. Is 2.50 cm the same precision as 2.5 cm? Why? A balance always reads 0.5 g high - is this systematic or random? How do you correct it? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|4')::uuid, 'PHY 107', 4, 'Graphical Analysis - The Heart of PHY 107', $nt$## 4.1 Why Graphs? Why Not Just Calculate?

You could calculate g from one pendulum measurement: Measure L=0.60 m, T=1.56 s, g = 4 pi^2 L / T^2 = 9.73. That is one calculation. But what if your timing was off by 0.1 s? Your g would be off by 13%. A graph uses 6-8 measurements, averages errors, and shows if your data follows theory. If points lie on a straight line, theory is correct. If one point is far off, you know it is a mistake (outlier) and can ignore it. If graph is curved when it should be straight, you know your method is wrong. Graphs are the most powerful tool in practical physics - examiners give more marks for graph than for calculation.

## 4.2 How to Plot a Graph - Step by Step

**Choose axes:** Independent variable (you change) on x-axis, dependent variable (you measure) on y-axis. Example: In pendulum, you change L, you measure T, so L on x, T^2 on y. In Hooke's law, you change load (F), you measure extension (e), so F on x, e on y (or vice versa - confirm with your lecturer, but be consistent). In lens experiment, 1/u on x, 1/v on y.

**Choose scale:** Scale must be simple (1, 2, 5, 10 units per cm, or multiples like 0.1, 0.2, 0.5). Never use 3, 7, 9 units per cm - it makes plotting and slope hard. Scale must cover at least 3/4 of graph paper - do not plot in a small corner. Scale does not need to start at zero unless theory says intercept is zero - if your data starts at 40 cm, you can start axis at 30 cm to use space, but note it.

**Label axes:** Write quantity + unit: e.g. 'T^2 (s^2)', 'L (m)', '1/v (cm^-1)'. Without unit, graph is meaningless.

**Plot points:** Use small neat crosses (+ or x), not thick dots. Plot all points accurately - a 1 mm error in plotting can change slope significantly. If a point is far from line, check if you plotted wrong or measured wrong - do not force it onto line.

**Best-fit line:** Draw a straight line through most points, with equal number of points above and below, and as close as possible. Do NOT join dot-to-dot zigzag - that is not a graph, it is a connect-the-dots puzzle. Use a ruler. If graph should be straight but points form a curve, you may have chosen wrong variables - e.g. T vs L is curve, T^2 vs L is straight.

**Slope:** Take two far apart points ON the line (not data points - use points on the line you drew), read their x and y, calculate slope = (y2 - y1) / (x2 - x1). Include unit. Example: y2=3.24, y1=1.61, x2=0.80, x1=0.40, slope = (3.24-1.61)/(0.80-0.40) = 1.63/0.40 = 4.075 s^2/m. Show slope triangle on graph - draw a large triangle, label points, show calculation on graph paper.

**Intercept:** Where line cuts y-axis (x=0). Read it directly. If line goes through origin, intercept = 0. If not, intercept has meaning - e.g. in lens experiment, intercept = 1/f.

## 4.3 Straight Line Equation - y = mx + c

Every straight-line graph can be written as y = m x + c, where m = slope, c = intercept. Most experiments are rearranged to this form. Example: Pendulum T = 2 pi sqrt(L/g). Square both sides: T^2 = (4 pi^2 / g) L. Compare with y = mx + c: y = T^2, x = L, m = 4 pi^2 / g, c = 0. So if you plot T^2 vs L, slope = 4 pi^2 / g, so g = 4 pi^2 / slope. This is how you get g from graph - you do NOT calculate g from each reading and average, you get it from slope - slope is more accurate because it uses all readings.

Other examples: Hooke's law F = k e -> y=F, x=e, slope=k. Ohm's law V = I R -> y=V, x=I, slope=R. Lens 1/v = -1/u + 1/f -> y=1/v, x=1/u, slope=-1, intercept=1/f. Refractive index sin i = n sin r -> y=sin i, x=sin r, slope=n, intercept=0.

## 4.4 Straightening Curves

If graph is curve, square, invert, or take log of one variable to straighten it. T vs L is curve, T^2 vs L is straight. v vs t for acceleration is straight, s vs t is curve, s vs t^2 is straight. 1/v vs 1/u for lens is straight. If you are told to plot a graph and it comes out curved, check if you should have plotted T^2, 1/x, log x, etc. Examiners often ask 'What graph would you plot to get a straight line?' - answer is usually 'Plot T^2 against L' or 'Plot 1/v against 1/u'.

## 4.5 Graph Paper - Practical Tips

Use pencil, not pen, for graph - you may need to erase. Use ruler for axes and best-fit line. Write your name, experiment title, and date on graph paper. Do not fold graph paper. If you make a mistake, erase neatly, do not scribble. In exam, you will be given graph paper - bring a ruler, pencil, eraser, and calculator. Do not use a pen for graph - it cannot be erased.

| Exam Trick: If graph is curve, square or invert one variable to straighten it. T vs L is curve, T^2 vs L is straight. 1/v vs 1/u for lens is straight. This trick alone can earn 5 marks. |
| --- |
| Quick Check 4: You plot T^2 vs L, slope=4.10 s^2/m. Find g. You plot V vs I, slope=5.0. What is resistance? Why is slope more accurate than single calculation? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|5')::uuid, 'PHY 107', 5, 'Experiment 1 - Simple Pendulum: Finding g', $nt$## 5.1 Aim, Apparatus, Theory

**Aim:** To determine acceleration due to gravity (g) using a simple pendulum, and to verify that T^2 is proportional to L.

**Apparatus:** Pendulum bob (metal, small, heavy), inextensible thread (about 1 m), retort stand with clamp, split cork (to hold thread), metre rule, stopwatch, protractor.

**Theory:** A simple pendulum is a bob on a string. When displaced by small angle and released, it oscillates with period T = 2 pi sqrt(L/g), where L = length from pivot to centre of bob, g = acceleration due to gravity. Squaring: T^2 = (4 pi^2 / g) L. This is y = m x form: y = T^2, x = L, slope m = 4 pi^2 / g, so g = 4 pi^2 / slope. We will measure T for different L, plot T^2 vs L, find slope, calculate g.

**Why small angle?** The formula T = 2 pi sqrt(L/g) is only true for small angles (less than 10 degrees). For large angles, period depends on amplitude and formula fails. So displace by small angle - about 5-10 degrees, or about 5 cm sideways for 1 m length.

## 5.2 Procedure - Step by Step

1. Fix thread to bob with a loop, pass through split cork, clamp cork to retort stand.
2. Measure length L from pivot (bottom of cork) to centre of bob using metre rule. Adjust to 90 cm.
3. Displace bob by small angle (about 5 cm sideways), release, let it oscillate.
4. Wait for 2-3 oscillations to settle, then start stopwatch when bob passes centre (lowest point) - this is easiest to judge.
5. Count 20 oscillations (one oscillation = bob goes from centre to one side, to other side, back to centre - or count 20 times it passes centre in same direction). Time 20 oscillations, divide by 20 to get T.
6. Repeat for same L to check, take average.
7. Change L to 80, 70, 60, 50, 40 cm, repeat steps 2-6.
8. Record in table.
9. Plot T^2 vs L, find slope, calculate g.

## 5.3 Table, Graph, Calculation

| L (m) | Time for 20 osc (s) - Trial 1 | Trial 2 | Average Time (s) | T (s) | T^2 (s^2) |
| --- | --- | --- | --- | --- | --- |
| 0.90 | 38.20 | 38.00 | 38.10 | 1.905 | 3.63 |
| 0.80 | 36.00 | 35.80 | 35.90 | 1.795 | 3.22 |
| 0.70 | 33.60 | 33.40 | 33.50 | 1.675 | 2.81 |
| 0.60 | 31.20 | 31.00 | 31.10 | 1.555 | 2.42 |
| 0.50 | 28.40 | 28.20 | 28.30 | 1.415 | 2.00 |
| 0.40 | 25.40 | 25.20 | 25.30 | 1.265 | 1.60 |

**Graph:** Plot T^2 (y) vs L (x). Should be straight line through origin. Slope = (3.63 - 1.60) / (0.90 - 0.40) = 2.03 / 0.50 = 4.06 s^2/m. Then g = 4 pi^2 / slope = 4 x 9.87 / 4.06 = 39.48 / 4.06 = 9.72 m/s2. True value 9.81, % error = |9.72-9.81|/9.81 x 100 = 0.92% - excellent.

## 5.4 Precautions, Sources of Error, Viva

**Precautions:** Small amplitude (<10 deg), no wind (close windows, no fan), count from centre, measure L to centre of bob, time many oscillations (20) to reduce reaction error, ensure thread is inextensible and bob does not rotate, ensure stand is stable, repeat readings.

**Sources of Error:** Reaction time in starting/stopping stopwatch, parallax in measuring L, air resistance, thread stretching, large amplitude, bob not moving in one plane (elliptical motion).

**Viva Questions:** Why do we time 20 oscillations, not 1? (To reduce reaction time error). Why small angle? (So motion is SHM, formula holds). Why does period not depend on mass? (Mass cancels in derivation, g is same for all masses). What is L? (Pivot to centre of bob, not to top). How would period change on Moon? (g smaller, T longer).

| Optometry Link: Timing and averaging is same skill as measuring pulse, reaction time, and visual response time. In clinic, you will time how long a patient takes to read a chart, how long tear film lasts (tear break-up time) - same timing skill. |
| --- |
| Quick Check 5: L=0.64 m, T=1.60 s. Find g from single reading. Why is graph method better? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|6')::uuid, 'PHY 107', 6, 'Experiment 2 - Hooke''s Law & Spring Constant', $nt$## 6.1 Aim, Theory

**Aim:** To verify Hooke's law and determine spring constant k of a spring.

**Theory:** Hooke's Law: Within elastic limit, extension is proportional to force. F = k e, where F = force (weight = mg), e = extension, k = spring constant (stiffness, N/m). If you plot F vs e, you get straight line through origin, slope = k. If you plot e vs F, slope = 1/k. Beyond elastic limit, spring does not return to original length - it is permanently deformed. Do not overload.

## 6.2 Procedure

1. Hang spring from retort stand, attach pointer and scale (or metre rule) beside it. Record original length (pointer position) with no load.
2. Add 50 g mass (0.5 N), wait for spring to settle, record new pointer position, calculate extension = new - original.
3. Add another 50 g (total 100 g), record, calculate extension.
4. Continue to 300 g, in steps of 50 g.
5. Remove masses one by one, record extension again (to check if spring returns - if it does, it is elastic).
6. Plot F (or load) vs extension.
7. Find slope = k.

## 6.3 Table, Graph, Calculation

| Load (g) | Force F = mg (N) | Pointer (cm) | Extension e (cm) | Extension e (m) |
| --- | --- | --- | --- | --- |
| 0 | 0 | 20.0 | 0.0 | 0.00 |
| 50 | 0.5 | 21.5 | 1.5 | 0.015 |
| 100 | 1.0 | 23.0 | 3.0 | 0.030 |
| 150 | 1.5 | 24.5 | 4.5 | 0.045 |
| 200 | 2.0 | 26.0 | 6.0 | 0.060 |
| 250 | 2.5 | 27.5 | 7.5 | 0.075 |

**Graph:** F vs e is straight line through origin, slope = (2.5 - 0) / (0.075 - 0) = 33.3 N/m. So k = 33.3 N/m. If graph curves at high load, elastic limit has been exceeded - note where it curves.

## 6.4 Precautions, Viva

**Precautions:** Do not overload beyond elastic limit, wait for spring to settle before reading, read pointer at eye level to avoid parallax, use same pointer position, ensure spring hangs vertically, do not swing spring.

**Viva:** What is Hooke's law? What is elastic limit? What is spring constant? What happens if you overload? How would you find k from e vs F graph? (Slope = 1/k, so k = 1/slope).

| Optometry Link: Cornea and sclera show elastic behaviour. Tonometry (measuring IOP) depends on how cornea deforms under force - like Hooke's law. Contact lens fitting depends on how lens deforms. Understanding elasticity helps you understand corneal biomechanics in keratoconus. |
| --- |
| Quick Check 6: Force 2 N gives extension 0.04 m. Find k. If you double force, what happens to extension? (Doubles, if within elastic limit) |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|7')::uuid, 'PHY 107', 7, 'Experiment 3 - Young''s Modulus', $nt$## 7.1 Aim, Theory

**Aim:** To determine Young's modulus (E) of a wire (e.g. steel).

**Theory:** When a wire is stretched, stress = Force / Area, strain = Extension / Original Length. Young's modulus E = Stress / Strain = (F / A) / (e / L) = F L / (A e). Area A = pi d^2 / 4, where d = diameter of wire (measured with micrometer). E is a property of material, not of wire - steel has E approx 2.0 x 10^11 Pa, copper 1.2 x 10^11 Pa, rubber 10^6 Pa (much smaller, much stretchier).

**E = F L / (A e) | A = pi d^2 / 4**

## 7.2 Procedure (Searle's Apparatus / Simple Wire)

1. Measure original length L of wire (e.g. 2.00 m) with metre rule.
2. Measure diameter d at several points along wire with micrometer, take average, calculate A.
3. Hang wire, attach pointer / vernier to measure extension. Record zero reading with small load (to straighten wire).
4. Add loads in steps (e.g. 1 kg, 2 kg...), wait, record extension e for each load.
5. Plot F vs e, slope = ? From E = F L / (A e), F = (E A / L) e, so F vs e graph has slope = E A / L, so E = (Slope x L) / A.
6. Calculate E.

> **Worked Example:** L=2.00 m, d=0.50 mm = 0.50 x 10^-3 m, A = pi x (0.50 x 10^-3)^2 / 4 = 1.96 x 10^-7 m^2. Slope of F vs e graph = 1000 N/m (from graph). Then E = (1000 x 2.00) / (1.96 x 10^-7) = 2000 / 1.96 x 10^-7 = 1.02 x 10^11 Pa. This is close to steel? Actually steel is 2.0 x 10^11, so this might be copper or aluminium - check your wire material.

## 7.3 Precautions, Viva

**Precautions:** Measure diameter at several points and average, wait for wire to settle, do not overload beyond elastic limit, avoid parallax, ensure wire is vertical and not twisted, measure extension from same pointer.

**Viva:** Define stress, strain, Young's modulus. Why is E independent of length? (It is material property). Why measure diameter at several points? (Wire may not be uniform). What is elastic limit?

> **Quick Check 7:** Define Young's modulus. A wire length 2 m, area 2 x 10^-7 m^2, force 10 N gives extension 1 mm. Find E.$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|8')::uuid, 'PHY 107', 8, 'Experiment 4 - Viscosity, Surface Tension & Capillarity', $nt$## 8.1 Viscosity - Resistance to Flow

**What is viscosity?** It is resistance to flow. Honey has high viscosity (flows slowly), water has low viscosity (flows quickly), air has very low viscosity. Viscosity is due to friction between layers of fluid. When a ball falls through liquid, it reaches terminal velocity when weight = upthrust + viscous drag. Stokes' Law: Drag F = 6 pi eta r v, where eta = viscosity, r = radius of ball, v = velocity.

**Experiment: Falling Ball Method:** Drop a small steel ball into a tall cylinder of oil/glycerine. Time it falling a known distance (e.g. 50 cm) after it reaches terminal velocity (mark two lines, time between them). Calculate terminal velocity v = distance / time. Measure radius of ball with micrometer, density of ball and liquid. Use formula:

**eta = 2 r^2 g (rho_ball - rho_liquid) / (9 v)**

**Precautions:** Ball must fall in centre, not touch walls, liquid must be at constant temperature (viscosity decreases with temperature - hot oil flows faster), measure terminal velocity, not initial acceleration, use small ball so Stokes' law holds (laminar flow).

## 8.2 Surface Tension - Skin on Water

**What is surface tension?** Molecules at surface of liquid are pulled inwards by neighbouring molecules, creating a skin that resists stretching. Surface tension gamma = Force / Length. Unit: N/m. Water has high surface tension (0.072 N/m), soap reduces it (that is why soap cleans - it breaks surface tension and spreads). Insects can walk on water because of surface tension, a needle can float on water if placed gently, even though steel is denser than water.

**Capillary Rise Method:** When a narrow tube (capillary) is dipped in water, water rises up tube because of surface tension and adhesion (water sticks to glass). Height h = 2 gamma cos theta / (rho g r), where theta = contact angle (0 for water on clean glass, cos theta = 1), r = radius of tube. Rearranged: gamma = (rho g r h) / (2 cos theta). Measure h with travelling microscope or metre rule, measure r with micrometer (or from known tube), calculate gamma.

**Capillary Rise: h = 2 gamma cos theta / (rho g r) | gamma = rho g r h / (2 cos theta)**

> **Worked Example:** Water rises 3.0 cm in tube radius 0.5 mm = 0.5 x 10^-3 m. rho=1000, g=10, cos theta=1. gamma = (1000 x 10 x 0.5 x 10^-3 x 0.03) / 2 = (0.15) / 2 = 0.075 N/m. Close to true 0.072 N/m.

## 8.3 Capillarity in Daily Life

Water rises in soil, in a sponge, in a paper towel, in a wick - all capillarity. Tears spread over cornea by capillarity - the tear film is thin and spreads because of surface tension. If surface tension is too high, tears bead up and do not spread (dry spots). If too low, tears spread too much and drain quickly. Contact lens wetting depends on surface tension - lens must be wettable (low contact angle) to be comfortable.

| Optometry Link - Very Important: Tears have surface tension. Tear film stability, contact lens wetting, and dry eye all depend on surface tension and viscosity. Artificial tears are designed to have viscosity close to natural tears. Capillary action is how tears spread over cornea and how aqueous humour flows. |
| --- |
| Quick Check 8: Why can a needle float on water? Why does soap help cleaning? What is viscosity? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|9')::uuid, 'PHY 107', 9, 'Experiment 5 - Heat: Specific Heat & Cooling', $nt$## 9.1 Specific Heat Capacity - Method of Mixtures

**Aim:** To determine specific heat capacity (c) of a metal (e.g. copper, aluminium).

**Theory:** Heat Q = m c delta T. When hot metal is dropped into cold water, heat lost by metal = heat gained by water + heat gained by calorimeter (container). If calorimeter is lagged (insulated), heat loss to surroundings is small. So: m_metal x c_metal x (T_hot - T_final) = m_water x c_water x (T_final - T_cold) + m_cal x c_cal x (T_final - T_cold). Rearranged to find c_metal.

**Procedure:**

1. Weigh metal block, heat it in boiling water (100 C) for 10 minutes.
2. Weigh calorimeter + water, record initial temperature of water (e.g. 25 C).
3. Quickly transfer hot metal to calorimeter, stir, record final steady temperature (e.g. 30 C).
4. Calculate c_metal.
5. Repeat.

> **Worked Example:** Metal 0.2 kg, T_hot=100 C, T_final=30 C, Water 0.1 kg, c_water=4200, T_cold=25 C, Calorimeter negligible. Heat gained by water = 0.1 x 4200 x (30-25) = 2100 J. Heat lost by metal = 0.2 x c x (100-30) = 14c. So 14c = 2100, c = 150 J/kg K. This is low - copper is 390, aluminium is 900, so this might be lead (130) or a different metal - check.

## 9.2 Newton's Law of Cooling - Cooling Curve

**Aim:** To verify Newton's law of cooling and plot cooling curve.

**Theory:** Rate of cooling is proportional to temperature difference between body and surroundings: Rate = k (T - T_surroundings). Hot body cools fast at first (large difference), then slower as it approaches room temperature. Cooling curve is exponential, not straight line.

**Procedure:** Heat water to 80 C, place in calorimeter, record temperature every minute as it cools to room temperature (e.g. 25 C), stir continuously, plot T vs time. Curve should be steep at first, flat later. To verify Newton's law, plot log(T - T_surroundings) vs time - should be straight line.

**Precautions:** Stir continuously for uniform temperature, lag calorimeter to reduce heat loss, read thermometer at eye level, do not touch thermometer bulb to container wall, record time accurately.

> **Quick Check 9:** Define specific heat capacity. Why does water take longer to cool than iron? What is Newton's law of cooling?$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|10')::uuid, 'PHY 107', 10, 'Experiment 6 - Waves: Sonometer & Resonance Tube', $nt$## 10.1 Sonometer - Frequency of a Stretched String

**Aim:** To verify laws of vibrating string and find frequency of tuning fork or unknown mass.

**Theory:** For a wire under tension T, mass per unit length mu, length L, frequency f = (1 / 2L) sqrt(T / mu). This is Mersenne's laws: f is inversely proportional to L (shorter = higher), proportional to sqrt(T) (tighter = higher), inversely proportional to sqrt(mu) (thicker = lower). In experiment, keep T constant (hang same weight), vary L by moving bridge, find L where wire resonates with tuning fork (loudest sound, paper rider jumps). Then f_tuning fork = (1 / 2L) sqrt(T / mu). Or, if you know f, you can find mu or T.

**Procedure:**

1. Set up sonometer, hang weight (e.g. 5 kg) to tension wire.
2. Place tuning fork (e.g. 512 Hz) near wire, move bridge to change L until wire vibrates strongly (resonance, paper rider flies off).
3. Measure L.
4. Repeat for different tuning forks, or different tensions.
5. Plot f vs 1/L (should be straight) or L vs 1/f.

> **Worked Example:** T = 50 N (5 kg x 10), mu = 0.001 kg/m, L = 0.20 m at resonance. f = (1 / (2 x 0.20)) x sqrt(50 / 0.001) = (1 / 0.40) x sqrt(50000) = 2.5 x 223.6 = 559 Hz. Close to 512 Hz fork? Maybe tension or mu is slightly off - check.

## 10.2 Resonance Tube - Speed of Sound

**Aim:** To determine speed of sound in air using resonance tube.

**Theory:** Resonance tube is a closed tube (one end closed by water, one open). When tuning fork is held above open end, air column resonates when length L = lambda / 4 (first resonance), 3 lambda / 4 (second), etc. For first resonance, lambda = 4 (L + correction), where correction = 0.6 x diameter (end correction because antinode is slightly outside tube). Speed v = f lambda = 4 f (L + 0.6d).

**v = 4 f (L1 + 0.6 d) for first resonance**

**Procedure:**

1. Fill tube with water, hold tuning fork (e.g. 512 Hz) above open end, slowly lower water level (increase air column length) until sound is loudest (resonance).
2. Measure L1 (length of air column).
3. Repeat for different forks.
4. Calculate v.
5. Plot L vs 1/f (straight line, slope = v/4).

**Precautions:** Hold fork close but not touching tube, move water slowly, listen for loudest sound, measure L to water surface, avoid parallax, keep temperature constant (speed depends on temperature).

| Optometry Link: Ultrasound A-scan uses sound waves to measure eye length. Resonance principle is used in hearing and in tuning of instruments. Sonometer is the physics behind guitar, piano, and vocal cords. |
| --- |
| Quick Check 10: Sonometer: L=0.25 m, T=100 N, mu=0.002 kg/m. Find f. Resonance tube: f=512 Hz, L1=0.16 m, d=0.02 m. Find v. |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|11')::uuid, 'PHY 107', 11, 'Experiment 7 - Light: Refractive Index by Pins, Real/Apparent Depth & Prism', $nt$## 11.1 Glass Block - No Parallax Method (Pin Method)

**Aim:** To determine refractive index (n) of glass block.

**Theory:** Snell's Law: n = sin i / sin r. If you plot sin i vs sin r, slope = n. This is more accurate than single calculation.

**Procedure - Step by Step:**

1. Place glass block on white paper, draw outline, draw normal (line perpendicular to block).
2. Draw incident ray at angle i=30 deg to normal, place two pins on incident ray (P1, P2).
3. Look through block from other side, place two pins (P3, P4) so they appear in line with P1, P2 (no parallax - move eye until pins appear in line, no relative movement).
4. Remove block, draw refracted ray through P3, P4, measure angle of refraction r.
5. Repeat for i=40, 50, 60 deg.
6. Calculate sin i, sin r, plot sin i vs sin r, slope = n. Or calculate n for each and average.

> **Worked Example:** i=45 deg, sin i=0.707, r=28 deg, sin r=0.469, n=0.707/0.469=1.51. Close to glass 1.52.

## 11.2 Real and Apparent Depth

**Aim:** To determine n of water/glass by real and apparent depth.

**Theory:** n = Real Depth / Apparent Depth. When you look at a coin in water, it appears shallower because light bends. Real depth is actual depth, apparent depth is where it appears to be.

**Procedure:**

1. Place pin at bottom of beaker, fill with water to known real depth (e.g. 10 cm).
2. Place another pin above water, move it until there is no parallax between it and image of pin in water (when you move eye, pins do not move relative to each other).
3. Measure apparent depth (distance from water surface to upper pin).
4. Calculate n = Real / Apparent.
5. Repeat for different depths, average.

> **Worked Example:** Real=12 cm, Apparent=9 cm, n=12/9=1.33 (water).

## 11.3 Prism - Minimum Deviation

**Aim:** To determine n of prism by minimum deviation.

**Theory:** When light passes through prism, it deviates by angle D. As you rotate prism, D decreases to minimum, then increases. At minimum deviation, light passes symmetrically through prism. Formula:

**n = sin((A + Dmin)/2) / sin(A/2) where A = prism angle (usually 60 deg)**

**Procedure:**

1. Place prism on paper, draw outline, measure A.
2. Shine ray through prism, trace incident and emergent rays, measure deviation D.
3. Rotate prism slowly, find position where D is minimum (ray stops moving one way and starts moving back).
4. Measure Dmin.
5. Calculate n.

> **Worked Example:** A=60 deg, Dmin=40 deg. n = sin((60+40)/2) / sin(60/2) = sin 50 / sin 30 = 0.766 / 0.5 = 1.53.

**Precautions for All Optics Experiments:** Remove parallax - move eye until pins appear in line, use sharp pins, thin lines, large angles (30-60 deg) for accuracy, draw lines with sharp pencil, place block exactly on outline, do not move block while placing pins.

| Optometry Link: Refractive index is the basis of all lenses. Pin method is the school version of what a focimeter does for spectacles. Real/apparent depth is why a fish appears closer to surface, and why a patient with a lens implant sees differently. |
| --- |
| Quick Check 11: i=60 deg, r=35 deg. Find n. Real depth 15 cm, apparent 10 cm. Find n. Prism A=60, Dmin=38 deg. Find n. |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|12')::uuid, 'PHY 107', 12, 'Experiment 8 - Lenses: Focal Length & Lens Power (Most Important for Optometry)', $nt$## 12.1 Why This Experiment Matters Most

This experiment will appear in your PHY 107 exam, and again in Optometry practicals, and again in clinic. If you master this one experiment, you master the core of optometry: How to find focal length, how to find power, how to use a lens to form an image. A focimeter is just an automated version of this experiment. A retinoscope is a version of this experiment on a real eye. Take this chapter seriously - read it twice.

## 12.2 Theory - Lens Formula and Power

**Lens Formula: 1/f = 1/v + 1/u (simplified, confirm with lecturer) | Lens Power: P = 1/f (f in metres)**

u = object distance (from lens to object), v = image distance (from lens to screen), f = focal length. All measured from optical centre of lens (middle of lens). For convex lens, f is positive. For concave lens, f is negative (virtual focus). Magnification M = v/u. If M > 1, magnified. If M < 1, diminished. If image is real, it can be projected on screen. If virtual, it cannot be projected - you see it by looking through lens.

## 12.3 Method 1: u - v Method (Most Common in Exam)

**Apparatus:** Optical bench (metre rule on stand), illuminated object (e.g. wire gauze with light behind, or candle), convex lens in holder, white screen, metre rule.

**Procedure - Step by Step:**

1. Set up bench: Object at 0 cm, lens at e.g. 20 cm, screen at far end. Ensure all are same height, on same optical axis (centres aligned).
2. Move lens or screen slowly until sharp image appears on screen. Image should be sharp, not blurred - move slowly back and forth to find sharpest point.
3. Measure u = distance from object to lens, v = distance from lens to screen. Record.
4. Move lens to new position (e.g. u = 30 cm, 40 cm, 50 cm), repeat to get 5-6 pairs of u, v.
5. For each pair, calculate 1/u, 1/v, and 1/f = 1/v + 1/u. Average f. OR plot 1/v vs 1/u graph - more accurate, examiners love it.

**Table:**

| u (cm) | v (cm) | 1/u (cm^-1) | 1/v (cm^-1) | 1/f = 1/v + 1/u (cm^-1) | f (cm) |
| --- | --- | --- | --- | --- | --- |
| 20.0 | 60.0 | 0.050 | 0.017 | 0.067 | 15.0 |
| 25.0 | 37.5 | 0.040 | 0.027 | 0.067 | 15.0 |
| 30.0 | 30.0 | 0.033 | 0.033 | 0.067 | 15.0 |
| 40.0 | 24.0 | 0.025 | 0.042 | 0.067 | 15.0 |
| 50.0 | 21.4 | 0.020 | 0.047 | 0.067 | 15.0 |

**Graph Method:** Plot 1/v (y) against 1/u (x). Should be straight line with slope -1 (if using 1/f = 1/v - 1/u form) or slope +? - confirm with lecturer's sign convention. Intercepts on both axes = 1/f. Example: If intercept = 0.067 cm^-1, f = 1/0.067 = 15.0 cm. Power P = 1/f = 1/0.15 m = +6.67 D. This graph method averages errors and is more accurate than single calculation - always use it if examiner asks for graph.

## 12.4 Method 2: Displacement Method (More Accurate, No Need for Object

## Distance)

**Theory:** Fix object and screen distance D apart, where D > 4f. There are two lens positions that give sharp image: one magnified (lens close to object), one diminished (lens close to screen). Distance between these two positions = d. Then:

**f = (D^2 - d^2) / (4D)**

**Procedure:**

1. Fix object and screen e.g. D = 80 cm apart.
2. Move lens from object towards screen, find first sharp image (magnified), record lens position L1.
3. Continue moving lens, image blurs, then becomes sharp again (diminished), record L2.
4. d = L2 - L1.
5. Calculate f.
6. Repeat for different D, average.

> **Worked Example:** D = 80 cm, L1 = 20 cm, L2 = 60 cm, d = 40 cm. f = (80^2 - 40^2) / (4 x 80) = (6400 - 1600) / 320 = 4800 / 320 = 15.0 cm. Same lens as before - good, methods agree.

**Why is this method better?** You do not need to measure u and v from lens centre (which is hard because lens is thick). You only need D (object to screen, easy) and d (distance between lens positions, easy). So it is more accurate.

## 12.5 Method 3: Plane Mirror / Pin Method (No Screen Needed)

**Procedure:** Place convex lens on plane mirror, place object pin above lens on optical axis. Move pin up/down until there is no parallax between pin and its image (when you move eye, pin and image do not move relative to each other). At this point, pin is at focal point, because light from pin after passing lens, reflecting off mirror, and passing lens again, returns to pin - this only happens if pin is at F. Distance from pin to lens = f. Measure it.

**Precautions for All Lens Experiments:** Lens, object, screen must be same height, on same optical axis. Avoid parallax - eye must be in line. Move lens/screen slowly, find sharpest image. Use metre rule with care, measure from lens centre (optical centre), not from edge. Do experiment in slightly dark room for sharp image. Ensure lens is clean, no fingerprints.

## 12.6 Concave Lens - How to Find Its Focal Length?

Concave lens alone cannot form real image on screen (it diverges light). So we use it with a convex lens: First, find image with convex lens alone (v1). Then place concave lens in contact with convex lens (or close), image shifts to new position v2 (further). Use combination formula: 1/F_combined = 1/f_convex + 1/f_concave. Find F_combined from u, v2, find f_convex from earlier, solve for f_concave (will be negative).

> **Worked Example:** Convex lens f=+15 cm. With concave in contact, combined F=+20 cm. 1/20 = 1/15 + 1/f_concave. 1/f_concave = 1/20 - 1/15 = (3-4)/60 = -1/60. f_concave = -60 cm. Power = -1.67 D.

| Clinical Link - Very Important: Focimeter / Lensmeter measures lens power exactly by this principle - it finds focal length and converts to dioptres. When you prescribe +2.00 D, you are prescribing f = 1/2 = 0.50 m = 50 cm. Retinoscopy is a u-v experiment on a real eye - you move a light and lens until you see a neutral reflex, which tells you the eye's far point, which tells you its refractive error. Master this experiment and you master retinoscopy. |
| --- |
| Quick Check 12: u=30 cm, v=30 cm. Find f and P. D=90 cm, d=30 cm. Find f by displacement method. Why is displacement method more accurate? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|13')::uuid, 'PHY 107', 13, 'Experiment 9 - Electricity: Ohm''s Law, Metre Bridge & Potentiometer', $nt$## 13.1 Ohm's Law - V vs I Graph

**Aim:** To verify Ohm's law and find resistance of a resistor.

**Theory:** Ohm's Law: V = I R. If you plot V vs I, you get straight line through origin, slope = R. If resistor is ohmic (metal at constant temperature), graph is straight. If it is non-ohmic (bulb, diode), graph curves because resistance changes with temperature.

**Procedure:**

1. Connect circuit: Battery -> Rheostat -> Ammeter (in series) -> Resistor -> back to battery. Voltmeter in parallel across resistor (positive to positive).
2. Check zero error of meters.
3. Close switch, adjust rheostat to get small current (e.g. 0.1 A), record V and I.
4. Increase current in steps (0.2, 0.3, 0.4...), record V and I.
5. Plot V vs I, find slope = R.
6. Repeat.

**Table:**

| I (A) | V (V) | R = V/I (ohm) |
| --- | --- | --- |
| 0.10 | 0.50 | 5.0 |
| 0.20 | 1.00 | 5.0 |
| 0.30 | 1.50 | 5.0 |
| 0.40 | 2.00 | 5.0 |

**Graph:** V vs I is straight line through origin, slope = (2.00-0)/(0.40-0) = 5.0 ohm. So R = 5.0 ohm.

## 13.2 Metre Bridge - Wheatstone Bridge in Practice

**Aim:** To find unknown resistance using metre bridge.

**Theory:** Wheatstone bridge: Four resistors in a diamond, galvanometer in middle. When bridge is balanced (galvanometer reads zero, no current through middle), R1/R2 = R3/R4. In metre bridge, R3 and R4 are lengths of wire (100 cm total), R1 is unknown, R2 is known. So R_unknown / R_known = l1 / l2, where l1 + l2 = 100 cm. So R_unknown = (l1 / (100 - l1)) x R_known.

**R / S = l1 / (100 - l1) where R = unknown, S = known**

**Procedure:**

1. Connect unknown R in left gap, known S (e.g. 10 ohm) in right gap, battery and galvanometer as in diagram.
2. Slide jockey along wire until galvanometer reads zero (balance point).
3. Measure l1 (distance from left end to balance point).
4. Calculate R.
5. Repeat with different S, average.

> **Worked Example:** S=10 ohm, l1=40 cm, l2=60 cm. R = (40/60) x 10 = 6.67 ohm.

## 13.3 Potentiometer - Comparing EMFs

**Aim:** To compare EMFs of two cells using potentiometer.

**Theory:** Potentiometer is a long wire with uniform resistance. When cell is connected, balance length l is proportional to EMF: E1 / E2 = l1 / l2. It is more accurate than voltmeter because at balance, no current is drawn from cell, so no internal resistance error. Voltmeter draws small current and gives terminal voltage, not EMF. Potentiometer gives true EMF.

**E1 / E2 = l1 / l2**

**Procedure:**

1. Connect driver cell (e.g. 2 V) to potentiometer wire, galvanometer to jockey.
2. Connect cell E1, find balance length l1 (galvanometer zero).
3. Replace with cell E2, find l2.
4. Calculate ratio. If E1 is known (e.g. standard cell 1.018 V), find E2 = E1 x l2 / l1.

**Precautions for All Electricity Experiments:** Ammeter in series, voltmeter in parallel, check polarity (+ to +), check zero error, do not leave circuit on long (wire heats, resistance changes), ensure connections are tight, use rheostat to limit current.

| Optometry Link: Potentiometer principle is used in many instruments to measure small voltages accurately - e.g. ERG measures microvolt potentials from retina, EOG measures eye movements. Understanding null methods (balance) helps you understand how sensitive instruments work. |
| --- |
| Quick Check 13: V=6 V, I=0.5 A. Find R. Metre bridge: S=5 ohm, l1=30 cm. Find R. Why is potentiometer more accurate than voltmeter? |$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|14')::uuid, 'PHY 107', 14, 'Sample Full Lab Report - Worked Example', $nt$Here is a complete report for the pendulum experiment. Use this as a template for every report. Copy the structure, change the experiment.

### Title: Experiment 1 - Determination of g using Simple Pendulum

### Aim: To determine acceleration due to gravity (g) using a simple pendulum.

### Apparatus: Pendulum bob, thread, retort stand, split cork, metre rule, stopwatch.

***Theory: T = 2 pi sqrt(L/g). Squaring: T^2 = (4 pi^2 / g) L. Plot T^2 vs L, slope = 4 pi^2 / g,***

### so g = 4 pi^2 / slope.

### Procedure: (Numbered, past tense) 1) Thread was fixed to bob and clamped... 2) Length

### was measured... 3) Bob was displaced by small angle... etc. (See Chapter 5 for full

### steps).

### Table of Results: (See Chapter 5 table - with units in header, 6 rows).

### Graph: T^2 (s^2) vs L (m), best-fit line, slope triangle shown, slope = 4.06 s^2/m.

***Calculation: g = 4 pi^2 / slope = 4 x 9.87 / 4.06 = 9.72 m/s2. % error = |9.72-9.81|/9.81 x***

### 100 = 0.92%.

### Precautions: Small amplitude, no wind, count from centre, measure L to centre, time 20

### oscillations, repeat.

### Conclusion: g was found to be 9.72 m/s2, within 0.92% of standard value 9.81 m/s2. Aim

### was achieved within experimental error. Errors were mainly due to reaction time and

### parallax in measuring L.

**Marking Scheme (Typical):** Title/Aim (2 marks), Apparatus (2), Theory (5), Procedure (5), Table (10), Graph (15), Calculation (10), Precautions (5), Conclusion (3), Viva (10), Neatness (3). Graph is the biggest single section - do not skip it!$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|15')::uuid, 'PHY 107', 15, 'Viva Questions, Exam Tips & 60 Practice Questions', $nt$## 15.1 Viva Questions - With Answers

Viva is oral questions after practical. Examiner asks you to explain what you did. Common questions and model answers:

**What is least count of vernier caliper / micrometer?** Vernier: 0.01 cm (0.1 mm) or 0.02 mm depending on type. Micrometer: 0.01 mm.

**What is zero error and how do you correct it?** Instrument does not read zero when it should. Close jaws, note error, subtract from all readings (corrected = measured - zero error).

**Define accuracy and precision.** Accuracy: closeness to true value. Precision: closeness of repeated readings to each other.

**Why do we time 20 oscillations, not 1?** To reduce reaction time error - reaction time (0.2 s) is small compared to 20 oscillations (30 s) but large compared to 1 oscillation (1.5 s).

**Why is T^2 vs L graph better than T vs L?** T^2 vs L is straight line, slope gives g easily, averages errors. T vs L is curve, hard to get g.

**What is parallax and how do you avoid it?** Reading from angle. Avoid by placing eye directly above pointer/meniscus, using mirror behind pointer.

**Why small angle for pendulum?** So motion is SHM, formula T=2 pi sqrt(L/g) holds. For large angle, period depends on amplitude.

**Define focal length and power. Relation?** Focal length is distance from optical centre to focus. Power P=1/f (f in metres), unit dioptre.

**What is refractive index?** n = c/v = sin i / sin r = Real depth / Apparent depth.

**Why is graph better than single calculation?** Graph uses all readings, averages errors, shows trend, slope is more accurate, outlier is visible.

**What is Hooke's law?** Within elastic limit, extension proportional to force, F=ke.

**What is Ohm's law?** V=IR, at constant temperature.

**Why does potentiometer give more accurate EMF than voltmeter?** At balance, no current drawn, so no internal resistance error.

## 15.2 Exam Tips - How to Score High

**Write units for every reading.** Table header must have unit, e.g. 'L (m)'.

**Plot graph with pencil, not pen.** Show slope triangle on graph, label points.

**Show one sample calculation fully.** Do not just write final answer - show formula, substitution, answer with unit.

**Precautions must be specific.** Not 'I was careful' but 'I measured L to centre of bob, timed 20 oscillations, used small angle.'

**Never cook results.** If your value is far off, write it honestly, explain possible error. Examiners check graph, not just value.

**Manage time:** In practical exam (usually 2-3 hours), spend 30 min on experiment, 30 min on graph, 30 min on calculation and report, 30 min on viva. Do not spend 2 hours on experiment and rush graph.

**Bring:** Ruler, pencil, eraser, calculator, pen, graph paper (if not provided), lab coat if required.

## 15.3 60 Practice Questions

Section A - Measurements & Errors (Q1-15):

1. Define least count.
2. Vernier: MSR=2.30 cm, coinciding=5, LC=0.01 cm, zero error=+0.02 cm. Find corrected.
3. Micrometer: Sleeve=4.5 mm, thimble=23, find reading.
4. Define accuracy, precision.
5. Define systematic vs random error, give 2 examples each.
6. What is parallax? How to avoid?
7. Define significant figures. How many s.f. in 2.50?
8. Convert 600 nm to m.
9. You measure g=9.50, true=9.81, find % error.
10. Why do we repeat readings and average?
11. What is zero error?
12. Define standard form.
13. What is density?
14. What is pressure?
15. Why must you record to instrument precision?

Section B - Graphs (Q16-25):

16. Why is graph better than single calculation?
17. What is slope? How to find it?
18. What is intercept?
19. You plot T^2 vs L, slope=4.10. Find g.
20. You plot V vs I, slope=5.0. Find R.
21. You plot sin i vs sin r, slope=1.52. Find n.
22. What graph would you plot to get straight line for pendulum?
23. What graph for lens?
24. How to choose scale?
25. What is best-fit line?

Section C - Mechanics & Heat Experiments (Q26-40):

26. State Hooke's law.
27. Define spring constant.
28. Define Young's modulus.
29. Define viscosity.
30. Define surface tension.
31. What is capillary rise?
32. Define specific heat capacity.
33. State Newton's law of cooling.
34. Sonometer: f = ?
35. Resonance tube: v = ?
36. Why small angle for pendulum?
37. Why time 20 oscillations?
38. What is elastic limit?
39. Why measure wire diameter at several points?
40. Why does viscosity decrease with temperature?

Section D - Optics & Electricity Experiments (Q41-60):

41. Define refractive index.
42. i=45 deg, r=28 deg, find n.
43. Real depth 12 cm, apparent 9 cm, find n.
44. Prism A=60, Dmin=40, find n.
45. Define focal length, power.
46. f=20 cm, find P.
47. u=30 cm, v=30 cm, find f.
48. D=80 cm, d=40 cm, find f by displacement method.
49. Why is displacement method more accurate?
50. How to find f of concave lens?
51. State Ohm's law.
52. V=6 V, I=0.5 A, find R.
53. Metre bridge: S=10 ohm, l1=40 cm, find R.
54. Potentiometer: E1/E2 = ?
55. Why is potentiometer more accurate than voltmeter?

56. What is parallax in pin method? How to avoid?
57. Why do we use large angles in optics?
58. What is no-parallax method?
59. Define focal length of lens.
60. Explain why lens experiment is important for optometry.$nt$, true) on conflict (id) do nothing;
insert into public.topics (id, course_code, position, title, body, published) values (md5('PHY 107|16')::uuid, 'PHY 107', 16, 'Formula Master Sheet', $nt$Vernier: Reading = MSR + (n x LC) - Zero Error

Micrometer: Reading = Sleeve + (Thimble x 0.01 mm) - Zero Error

Errors: % Error = (|Measured - True| / True) x 100%

Graph: y = m x + c | Slope = (y2 - y1)/(x2 - x1)

Pendulum: T = 2 pi sqrt(L/g) | g = 4 pi^2 / Slope of T^2 vs L

Hooke: F = k e | Young: E = F L / (A e) | A = pi d^2 / 4

Viscosity: F = 6 pi eta r v | eta = 2 r^2 g (rho_ball - rho_liquid) / (9 v)

Surface: gamma = rho g r h / (2 cos theta) | Capillary: h = 2 gamma cos theta / (rho g r) Heat: Q = m c delta T | Newton's Cooling: Rate proportional to (T - T_surr)

Sound: v = f lambda | Sonometer: f = (1/2L) sqrt(T/mu) | Resonance: v = 4 f (L + 0.6 d) Optics: n = sin i / sin r = Real / Apparent | Prism: n = sin((A+Dmin)/2) / sin(A/2)

Lenses: 1/f = 1/v + 1/u | P = 1/f (f in m) | Displacement: f = (D^2 - d^2)/(4D)

Electricity: V = I R | R/S = l1/(100 - l1) | E1/E2 = l1/l2

**Measure carefully. Plot neatly. Think like an optometrist.**

Prepared for Optometry Students - PHY 107 Long Detailed Note$nt$, true) on conflict (id) do nothing;
