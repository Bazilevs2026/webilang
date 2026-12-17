/* Shared, deterministic 20-minute plans; no student data or model calls. */
(function(root){
const levels=['A1','A2','B1','B2','C1','C2'];
const modules=[
{id:'jobs',title:'Jobs & Money',language:'en',level:'A2',focus:'jobs, skills, earning money',vocab:['job','earn','get paid','skills','client','experience','employer','training'],case:'Baz wants to earn money. Imagine a small business a teenager could start.',task:'Job interview: learner applies for a job; tutor asks about skills and experience.'},
{id:'video-games',title:'Video Games',language:'en',level:'A2',focus:'gaming habits, teamwork and game design',vocab:['play','win','lose','level','team','challenge','strategy','immersive'],case:'Imagine a game studio designing a game for new players. What makes it enjoyable?',task:'Design and pitch a game, negotiate two features.'},
{id:'gender-roles',title:'Gender Roles',language:'en',level:'B2',focus:'social expectations, stereotypes and equal opportunities',vocab:['role','choice','fair','expectation','stereotype','equal opportunity','bias','social norms'],case:'Two fictional applicants have identical qualifications but different assumptions are made about them. Discuss fair criteria.',task:'Discuss a fictional workplace policy and propose a fair solution without stereotyping individuals.'},
{id:'art-lab',title:'Art Lab',language:'en',level:'B1',focus:'artistic freedom, patrons and interpretation',vocab:['painting','artist','idea','freedom','patron','commission','censorship','compromise'],case:'Rivera and Rockefeller: discuss a disagreement between an artist and a sponsor about a commissioned artwork.',task:'Roleplay artist and patron negotiating an acceptable solution.'},
{id:'art-value',title:'What makes art valuable?',language:'en',level:'B2',focus:'artistic, personal and market value',vocab:['price','value','rare','collector','auction','provenance','scarcity','perceived value'],case:'Salvator Mundi sold for $450,312,500 in 2017; Comedian sold for $6.24 million in 2024. Historical auction prices, not current appraisals. Discuss why prices differ.',task:'Hypothetical collector roleplay: choose between fictional offers, negotiate and justify trade-offs.'},
{id:'happiness',title:'Happiness',language:'en',level:'C1',focus:'contentment, ambition and adaptation',vocab:['happy','goal','enough','habit','contentment','strive for','hedonic adaptation','baseline'],case:'Imagine someone reaching a major goal but soon wanting something new. Consider ambition and contentment.',task:'Advise a fictional person and discuss whether pursuing happiness can undermine it.'},
{id:'russian-transport',title:'Транспорт',language:'ru',level:'A2',focus:'поездки, маршруты и транспорт',vocab:['автобус','поезд','билет','остановка','пересадка','маршрут','расписание','удобство'],case:'Вы приехали в новый город. Нужно выбрать транспорт и объяснить свой маршрут.',task:'Ролевая игра: пассажир спрашивает дорогу, уточняет расписание и покупает билет.'},
{id:'russian-introductions',title:'Знакомство',language:'ru',level:'A1',focus:'знакомство, интересы и общение',vocab:['имя','город','работа','учёба','увлечение','знакомство','общие интересы','впечатление'],case:'Два человека впервые встретились на международном мероприятии. Как начать разговор?',task:'Ролевая игра: познакомьтесь, задайте вопросы и найдите общую тему.'},
{id:'free',title:'Free conversation',language:'en',level:'B1',focus:'a topic chosen by the learner',vocab:['like','prefer','because','example','agree','suggest','perspective','trade-off'],case:'Ask the learner for a real interest or a fictional scenario; do not assume their personal circumstances.',task:'Learner leads a discussion, asks the tutor questions and explains a choice.'}
];
const bands={
A1:{words:3,goal:'Understand simple questions and answer with short supported sentences.',language:'Use present simple, be/have, basic questions and short model phrases; offer two choices and repeat slowly.'},
A2:{words:4,goal:'Describe familiar situations and give simple reasons.',language:'Use everyday collocations, past/present/future, simple comparisons and because; offer sentence starters.'},
B1:{words:5,goal:'Explain opinions and narrate a situation with supporting details.',language:'Use connected speech, modal verbs, comparisons, first/second conditional when appropriate; prompt for examples.'},
B2:{words:6,goal:'Develop and justify arguments, respond to counterarguments and negotiate.',language:'Use precise collocations, hedging, concession, complex clauses and hypothetical reasoning.'},
C1:{words:7,goal:'Evaluate nuanced arguments and speak flexibly with precise language.',language:'Use register-sensitive vocabulary, idiomatic collocations, qualification and synthesis; challenge assumptions.'},
C2:{words:8,goal:'Sustain sophisticated discourse, analyse ambiguity and refine register.',language:'Use rhetorical nuance, stylistic precision, implicit meaning and competing interpretations; correct only meaningful issues.'}
};
const ruBands={A1:'Простые вопросы, настоящее время, короткие фразы и выбор из двух вариантов.',A2:'Бытовые ситуации, прошедшее и будущее время, простые падежные конструкции, причины.',B1:'Связные ответы, объяснение мнения, вид глагола и падежи в контексте.',B2:'Аргументация, сложные предложения, уступка, гипотезы и точные словосочетания.',C1:'Нюансы, регистр, фразеология, оценка аргументов и точность.',C2:'Стилистические оттенки, неоднозначность, идиоматичность и сложная аргументация.'};
const durations=[10,20,40,60];
const guideTimes={10:['0–2','2–4','4–6','6–8','8–10'],20:['0–3','3–6','6–11','11–17','17–20'],40:['0–3','3–10','10–22','22–35','35–40'],60:['0–3','3–13','13–31','31–52','52–60']};
const moduleTimes={10:['0–2','2–4','4–5','5–6','6–8','8–10'],20:['0–3','3–6','6–10','10–13','13–18','18–20'],40:['0–3','3–10','10–17','17–22','22–35','35–40'],60:['0–3','3–13','13–23','23–31','31–52','52–60']};
function plan(id,level,topic='',minutes=20){
const m=modules.find(x=>x.id===id),b=bands[level];if(!m||!b||!durations.includes(minutes))return null;
const ru=m.language==='ru',title=String(topic||m.title).trim().slice(0,120),words=m.vocab.slice(0,b.words),lang=ru?ruBands[level]:b.language;
const objective=ru?'Развить устную речь по теме «'+m.focus+'» на уровне '+level+'. '+lang:b.goal+' Topic: '+m.focus+'.';
const sections=[
{title:ru?'Разминка и тема':'Connect to the topic',content:ru?'Свяжите тему с ответом ученика. '+m.focus:'Connect the topic to the learner’s interests: '+m.focus+'. Ask one level-appropriate question.'},
{title:ru?'Лексика':'Language in context',content:words.join(' · ')+'. '+(ru?'Объясните на примерах, попросите употребить слова.':'Model the expressions, then elicit original examples.')},
{title:ru?'Ситуация':'Explore a case',content:m.case+' '+lang},
{title:ru?'Практика':'Guided speaking',content:ru?'Задайте один вопрос, дождитесь ответа, помогите уточнить мысль. '+lang:'Ask one question at a time; elicit reasons or examples at the selected level. '+lang},
{title:ru?'Ролевая игра':'Speaking challenge',content:m.task},
{title:ru?'Итоги':'Reflection',content:ru?'Подведите итог, отметьте конкретное достижение, исправьте одну важную ошибку, предложите следующую цель.':'Ask the learner to summarise their position. Praise a specific success, give one useful correction and a next practice target.'}
].map((x,i)=>({...x,id:'p'+(i+1)}));
const times=moduleTimes[minutes];const brief=[minutes+'-minute total lesson, flexible transition; do not interrupt a student to meet a timestamp. Language: '+(ru?'Russian':'English')+'. CEFR '+level+'. '+lang,times[0]+' min: Warm-up.',...sections.slice(1).map((x,i)=>times[i+1]+' min: '+x.content),minutes<=10?'Focus on one useful language point and a brief practical exchange.':minutes>=40?'Extend the discussion with contrasting viewpoints, follow-up examples and additional roleplay turns; give more student speaking time, not longer tutor monologues.':'Keep each stage compact.','If the learner needs more time, shorten later stages; never invent module details or mastery.'].join('\n');
return {id,level,title,language:m.language,objective,brief,sections,minutes};
}
const api={modules,levels,plan,durations,guideTimes,moduleTimes};if(typeof module!=='undefined')module.exports=api;else root.WebilangLukasPlans=api;
})(typeof window!=='undefined'?window:null);
