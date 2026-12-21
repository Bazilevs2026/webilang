create table public.webilang_teacher_lesson_plans (
id uuid primary key default gen_random_uuid(),
owner_id uuid references auth.users(id) on delete cascade,
slug text unique,
title text not null check (char_length(title) between 1 and 120),
module text not null check (module in ('art-lab','jobs','free')),
level text not null check (level in ('A1','A2','B1','B2','C1','C2')),
minutes integer not null check (minutes in (10,20,21,30,40,50,60)),
objective text not null check (char_length(objective)<=500),
brief text not null check (char_length(brief)<=2500),
body text not null check (char_length(body) between 1 and 16000),
created_at timestamptz not null default now(),
check (owner_id is null or slug is null)
);
alter table public.webilang_teacher_lesson_plans enable row level security;
revoke all on public.webilang_teacher_lesson_plans from public, anon, authenticated;
grant select,insert,update on public.webilang_teacher_lesson_plans to authenticated;
create index webilang_teacher_lesson_plans_owner_date on public.webilang_teacher_lesson_plans(owner_id,created_at desc);
create policy teacher_plans_read on public.webilang_teacher_lesson_plans for select to authenticated using ((owner_id is null or owner_id=(select auth.uid())) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())));
create policy teacher_plans_insert on public.webilang_teacher_lesson_plans for insert to authenticated with check (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())));
create policy teacher_plans_update on public.webilang_teacher_lesson_plans for update to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid()))) with check (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())));
insert into public.webilang_teacher_lesson_plans (slug,title,module,level,minutes,objective,brief,body) values ('art-lab-finale','Everything Has a Price. Or Does It?','art-lab','B1',60,'Distinguish market, sentimental, historical and cultural value; explain and defend valuations; negotiate a sale or refusal using four target expressions; reach a reasoned group decision.','60-minute B1–B2 speaking finale. 0–5: warm up with a personal object; expensive vs priceless. 5–15: estimate values before revealing fictional backstories: childhood-home photo, musician’s guitar, soldier’s letter, grandmother’s cup, heirloom watch, famous artist’s napkin sketch. Ask for revised prices and reasons. 15–28: antique shop buyer/owner; secret owner motivations (urgent money, emotional attachment, donation only, no resale); negotiate, then swap. 28–40: offers: childhood toy $10k, diary $50k, family ring $100k, first painting $25k. Students accept, refuse or set conditions; explore loans/donations. 40–55: museum must raise $200k: sketch $80k, children’s paintings $5k, manuscript $120k, guitar $70k, wartime letters $45k, sculpture $150k. Assign director, artist, historian, local resident, collector, community advocate. Agree which objects to sell and justify compromise. 55–60: discuss “Some things are too valuable to be sold”; give each learner one strength and one improvement. Language: priceless, irreplaceable, sentimental value, provenance, heirloom, worth a fortune, I couldn’t bring myself to part with it, Would you consider…, I would agree on condition that…, It is a matter of principle. Use short prompts, invite learners by name, never impersonate them. Assess communication, vocabulary, grammar and task outcome on a 1–3 scale. All prices and stories are fictional; no real purchases.','TEACHER PLAN • B1–B2 • 60 minutes • 2–6 learners

PREPARATION
Bring familiar objects or photos; conceal backstories until the opening bids. Print or share role cards from the PDF.

60-minute B1–B2 speaking finale. 0–5: warm up with a personal object; expensive vs priceless. 5–15: estimate values before revealing fictional backstories: childhood-home photo, musician’s guitar, soldier’s letter, grandmother’s cup, heirloom watch, famous artist’s napkin sketch. Ask for revised prices and reasons. 15–28: antique shop buyer/owner; secret owner motivations (urgent money, emotional attachment, donation only, no resale); negotiate, then swap. 28–40: offers: childhood toy $10k, diary $50k, family ring $100k, first painting $25k. Students accept, refuse or set conditions; explore loans/donations. 40–55: museum must raise $200k: sketch $80k, children’s paintings $5k, manuscript $120k, guitar $70k, wartime letters $45k, sculpture $150k. Assign director, artist, historian, local resident, collector, community advocate. Agree which objects to sell and justify compromise. 55–60: discuss “Some things are too valuable to be sold”; give each learner one strength and one improvement. Language: priceless, irreplaceable, sentimental value, provenance, heirloom, worth a fortune, I couldn’t bring myself to part with it, Would you consider…, I would agree on condition that…, It is a matter of principle. Use short prompts, invite learners by name, never impersonate them. Assess communication, vocabulary, grammar and task outcome on a 1–3 scale. All prices and stories are fictional; no real purchases.

ASSESSMENT (1–3 each; total /12)
Communication: 1 brief answers with prompts; 2 explains views and responds; 3 develops arguments and negotiates actively.
Vocabulary: 1 basic vocabulary; 2 accurate target expressions; 3 precise and varied natural expression.
Grammar: 1 errors impede meaning; 2 clear use of conditions, modals and comparisons; 3 varied, flexible accurate structures.
Task outcome: 1 incomplete; 2 workable justified decision; 3 balanced perspectives and compromises.

ADAPTATION: A2+ use sentence starters and fewer objects; C1 require ethical counterarguments and uncertain provenance.');