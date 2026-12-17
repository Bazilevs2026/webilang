/* Fresh, student-facing one-page guide for a 20-minute speaking lesson.
 * Structured data only; the same saved guide is used by the learner and Lukas.
 */
(function(root){
'use strict';
const timingByMinutes={10:['0–2','2–4','4–6','6–8','8–10'],20:['0–3','3–6','6–11','11–17','17–20'],40:['0–3','3–10','10–22','22–35','35–40'],60:['0–3','3–13','13–31','31–52','52–60']};
const levels=['A1','A2','B1','B2','C1','C2'];
const counts={A1:3,A2:4,B1:5,B2:5,C1:5,C2:5};
function spec(minutes=20,level='B1'){const m=timingByMinutes[minutes]?minutes:20;return {minutes:m,timings:timingByMinutes[m],words:m===10?Math.min(3,counts[level]||5):counts[level]||5,questions:m===10?1:m===20?2:m===40?4:5,tasks:m===10?1:m===20?2:m===40?3:4};}
const examples={
 jobs:{words:[['earn','I earn money by working.'],['get paid','When do you get paid?'],['skills','I have good communication skills.'],['flexible hours','Flexible hours help me study.'],['job security','Job security matters to me.']],questions:['What makes a job attractive besides money?','Would you choose a higher salary or more free time? Why?'],scenario:'A small café needs help on weekends. It offers good pay but the shifts are long. You are considering the job.',tasks:['Ask two questions about the job.','Decide whether to accept the offer and explain your reasons.']},
 'video-games':{words:[['challenge','This challenge is fun.'],['team','We work as a team.'],['strategy','We need a better strategy.'],['gameplay','The gameplay is easy to learn.'],['replay value','The game has great replay value.']],questions:['What makes people return to a game?','Should games reward skill or time spent playing?'],scenario:'A small game studio has to choose between a shorter story with great replay value and a longer story that players may finish only once.',tasks:['Choose one approach and explain it.','Negotiate a compromise with Lukas.']},
 'gender-roles':{words:[['role','People have different roles.'],['choice','Everyone should have a choice.'],['fair','That seems fair.'],['assumption','That assumption may be wrong.'],['equal opportunity','Everyone deserves equal opportunity.']],questions:['When can a social expectation become limiting?','How can people challenge assumptions respectfully?'],scenario:'Two friends are planning a community event and are assigned tasks according to stereotypes rather than their interests.',tasks:['Suggest a fairer way to divide responsibilities.','Respond to a person who prefers the old arrangement.']},
 'art-lab':{words:[['artist','The artist has a new idea.'],['message','What is the message?'],['freedom','Artists need creative freedom.'],['commission','The museum commissioned a mural.'],['compromise','Can we reach a compromise?']],questions:['Should an artist adapt a work for a particular audience?','When does a compromise damage the original idea?'],scenario:'A library commissions a sculpture for its entrance. The artist wants an abstract work; visitors prefer something familiar.',tasks:['Suggest what the artist could create.','Negotiate an agreement with the library representative.']},
 'art-value':{words:[['price','What is the price?'],['value','It has personal value.'],['rare','This print is rare.'],['provenance','The provenance is documented.'],['perceived value','Perceived value can change.']],questions:['Can something have great personal value but little market value?','How much should reputation influence a buyer’s decision?'],scenario:'A collector has a fictional budget of $10,000. One offer is a famous artist’s small signed print; another is a large painting by a new artist.',tasks:['Choose one or suggest splitting the budget.','Justify your choice to a skeptical friend.']},
 happiness:{words:[['goal','I have a new goal.'],['enough','This is enough for me.'],['habit','Reading is a good habit.'],['contentment','Contentment can coexist with ambition.'],['strive for','I strive for a better balance.']],questions:['What is the difference between pleasure and lasting satisfaction?','Can pursuing a goal reduce the enjoyment of everyday life?'],scenario:'Two colleagues get the same promotion. One celebrates and makes time for friends; the other immediately starts planning the next step.',tasks:['Explain why their experiences might differ.','Suggest how either could balance ambition and contentment.']},
 'russian-transport':{words:[['билет','Я покупаю билет.'],['остановка','Где остановка?'],['маршрут','Какой маршрут выбрать?'],['пересадка','Нужна одна пересадка.'],['расписание','Посмотрите расписание.']],questions:['Какой транспорт удобнее для вас?','Что вы делаете, когда поезд опаздывает?'],scenario:'Вы приехали в новый город. Вам нужно попасть на встречу через тридцать минут. Автобус дешевле, но такси быстрее.',tasks:['Уточните время и стоимость поездки.','Выберите транспорт и объясните почему.']},
 'russian-introductions':{words:[['имя','Как вас зовут?'],['город','Я живу в этом городе.'],['работа','Где вы работаете?'],['увлечение','Моё увлечение — музыка.'],['общие интересы','У нас общие интересы.']],questions:['Как вы обычно знакомитесь с людьми?','Какие вопросы помогают найти общие интересы?'],scenario:'Вы пришли на встречу языкового клуба, где никого не знаете. Рядом с вами новый участник.',tasks:['Представьтесь и задайте два вопроса.','Найдите общий интерес и предложите продолжить разговор.']}
};
function mode(value,moduleId){return value==='module'&&moduleId!=='free'?'module':'guide';}
function text(value,max){return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';}
function clean(raw,plan){
 if(!raw||!plan||!levels.includes(plan.level))return null;
 const shape=spec(plan.minutes,plan.level);const objective=text(raw.objective,160),scenario=text(raw.scenario,290),wrap=text(raw.wrap,140);
 const words=Array.isArray(raw.words)?raw.words.slice(0,shape.words).map(w=>({term:text(w?.term,45),example:text(w?.example,105)})).filter(w=>w.term&&w.example):[];
 const list=(a,n)=>Array.isArray(a)?a.slice(0,n).map(x=>text(x,155)).filter(Boolean):[];
 const questions=list(raw.questions,shape.questions),tasks=list(raw.tasks,shape.tasks);
 if(!objective||!scenario||!wrap||words.length<shape.words||questions.length!==shape.questions||tasks.length!==shape.tasks)return null;
 return {v:3,minutes:shape.minutes,source:raw.source==='ai'?'ai':'template',title:text(plan.title,120),level:plan.level,language:plan.language,objective,words,questions,scenario,tasks,wrap};
}
function fallback(plan){
 const level=plan.level,ru=plan.language==='ru',topic=plan.title,shape=spec(plan.minutes,level);const basic=['A1','A2'].includes(level),advanced=['B2','C1','C2'].includes(level);
 const custom=plan.id==='free'||!examples[plan.id];
 const entry=examples[plan.id]||{words:[['like','I like it.'],['prefer','I prefer this option.'],['because','I like it because it is useful.'],['suggest','I suggest trying this.'],['perspective','Consider another perspective.']],questions:['What interests you about '+topic+'?','What is one challenge connected with '+topic+'?'],scenario:'Imagine a friend asks you to help make a decision related to '+topic+'. You have two possible approaches and need to agree on one.',tasks:['Describe the options.','Choose one and explain why.']};
 const moduleTitles={jobs:'Jobs & Money','video-games':'Video Games','gender-roles':'Gender Roles','art-lab':'Art Lab','art-value':'What makes art valuable?',happiness:'Happiness','russian-transport':'Транспорт','russian-introductions':'Знакомство'};
 const edited=!custom&&moduleTitles[plan.id]!==topic;
 const basicQs={
 jobs:['What job do you like?','Do you prefer more money or more free time?'],
 'video-games':['What games do you like?','Do you like playing alone or with friends?'],
 'gender-roles':['What tasks do you enjoy?','How can two people share tasks fairly?'],
 'art-lab':['What art do you like?','Should the artist or the customer choose?'],
 'art-value':['What art do you like?','Would you buy a beautiful painting or a famous one?'],
 happiness:['What makes you happy?','Do you prefer relaxing or reaching a goal?'],
 'russian-transport':['Какой транспорт вам нравится?','Что удобнее: автобус или такси?'],
 'russian-introductions':['Как вас зовут?','Что вы любите делать?']
 };
 const basicScenarios={jobs:'A café needs help on Saturdays. It pays well. You must work for six hours.', 'video-games':'You and a friend want to play a new game. You like adventure. Your friend likes racing.','gender-roles':'Two people plan a party. They both want to choose their tasks.','art-lab':'A library wants a new sculpture. The artist likes modern art. The visitors like familiar art.','art-value':'You can buy a small print by a famous artist or a big painting by a new artist.',happiness:'Two friends have a free afternoon. One wants to finish a project. One wants to relax.','russian-transport':'Вам нужно доехать до встречи. Автобус дешёвый. Такси быстрое.','russian-introductions':'Вы в языковом клубе. Рядом новый участник.'};
 let question1=custom&&basic?'What do you like about '+topic+'?':basic?(basicQs[plan.id]?.[0]||entry.questions[0]):entry.questions[0];
 let question2=custom&&basic?'Can you give one example?':basic?(basicQs[plan.id]?.[1]||entry.questions[1]):entry.questions[1];
 
 let scenario=basic?(basicScenarios[plan.id]||entry.scenario):entry.scenario;
 if(edited){question1=ru?'Что вы думаете о теме «'+topic+'»?':'What interests you about '+topic+'?';question2=ru?'Как эта тема связана с уроком?':'How does this topic connect with '+moduleTitles[plan.id]+'?';scenario=ru?'Представьте ситуацию по теме «'+topic+'», в которой нужно выбрать один из двух вариантов.':'Imagine two people discussing '+topic+' in the context of '+moduleTitles[plan.id]+'. They need to agree on a practical choice.';}
 const tasks=edited?(ru?['Предложите два варианта.','Выберите вариант и объясните почему.']:['Suggest two options connected to the topic.','Agree on one option and justify your decision.']):basic?(ru?['Опишите ситуацию простыми словами.','Выберите вариант и скажите почему.']:['Describe the situation in two short sentences.','Choose an option and give one reason.']):advanced?[entry.tasks[0],entry.tasks[1]+' Consider a counterargument.']:entry.tasks;
 const extraQuestions=ru?(basic?['Приведите пример.','А как вы поступите?','Что вы выберете в другой ситуации?']:['Какие альтернативные точки зрения возможны?','Какие последствия может иметь такой выбор?','Что могло бы изменить ваше мнение?']):(basic?['Can you give an example?','What would you do?','What would you choose in another situation?']:['What alternative perspectives are possible?','What could the consequences of that choice be?','What evidence might change your view?']);const extraTasks=ru?(basic?['Поменяйтесь ролями и задайте вопрос.','Объясните свой выбор ещё раз.']:['Поменяйтесь ролями и рассмотрите возражение.','Уточните своё решение с учётом нового условия.']):(basic?['Swap roles and ask one question.','Explain your choice again.']:['Swap roles and respond to an objection.','Revise the decision after a new constraint.']);
 return clean({source:'template',objective:ru?(basic?'Скажите, что вы думаете, и объясните почему.':'Объясните свою точку зрения, приведите пример и ответьте на вопрос.'):(basic?'Give a simple opinion and one reason.':advanced?'Justify a position, qualify it and respond to a different view.':'Explain a choice with reasons and examples.'),words:entry.words.slice(0,shape.words).map(([term,example])=>({term,example})),questions:[question1,question2,...extraQuestions].slice(0,shape.questions),scenario,tasks:[...tasks,...extraTasks].slice(0,shape.tasks),wrap:ru?'Назовите одно новое выражение и употребите его в предложении.':'Use one new expression in a final sentence.'},plan);
}
function sections(g){
 if(!g)return [];
 const ru=g.language==='ru';
 return [{id:'warm',title:ru?'Разминка':'Warm-up',content:''},{id:'words',title:ru?'Ключевые выражения':'Key language',content:g.words.map(w=>w.term+' — '+w.example).join('\n')},{id:'discussion',title:ru?'Обсуждение':'Discuss',content:g.questions.join('\n')},{id:'scenario',title:ru?'Ситуация':'Speaking situation',content:[g.scenario,...g.tasks].join('\n')},{id:'wrap',title:ru?'Итоги':'Reflection',content:g.wrap}].map((x,i)=>({...x,time:spec(g.minutes,g.level).timings[i]}));
}
const api={mode,clean,fallback,sections,counts,spec};
if(typeof module!=='undefined')module.exports=api;else root.WebilangLukasGuide=api;
})(typeof window!=='undefined'?window:null);
