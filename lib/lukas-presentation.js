/* Learner-facing Lukas lesson materials. Uses only approved local curriculum assets.
   Presentation controls stay in the Direct classroom; no new classroom buttons. */
(function(root){
'use strict';
const decks={
 jobs:{
  intro:['What makes a good job?','Imagine choosing your first job.','High pay','Interesting work','Flexible hours','Which matters most to you, and why?','/jobs/a2/assets/job-island.jpg'],
  vocab:[['earn','receive money for work'],['get paid','receive payment for a job'],['skills','things you can do well'],['client','someone who pays for a service'],['experience','knowledge gained through doing something'],['employer','a person or company that hires workers'],['training','learning to do a job'],['business','an activity that makes money']],
  case:['Baz’s first business','Omsk, 1989. Baz is 16. He wants to earn money and become financially independent.','What could he sell?','Who would buy it?','How could he find customers?','Suggest a business idea and explain how it could work.'],
  practice:['Unusual jobs','Imagine each of these jobs is available. Compare the work, skills and challenges.','Island caretaker','Ice cream taster','NASA rover operator','Which job would you choose? Explain what you would need to do well.','/jobs/a2/assets/job-icecream.jpg'],
  role:['Job interview','You are applying for a job. Lukas is the interviewer.','Introduce yourself','Describe your skills','Explain your experience','Why should the employer choose you?','/jobs/a2/assets/job-nasa.jpg'],
  end:['Your next step','Think about what you could do to earn money.','A job you would enjoy','A skill you already have','A skill you want to develop','What have you learned about work today?']
 },
 'video-games':{
  intro:['What makes a game fun?','Different players enjoy different things.','Exploration','Competition','Teamwork','Which kind of game do you enjoy most, and why?'],
  vocab:[['play','take part in a game'],['win','finish successfully'],['lose','not win'],['level','a stage of a game'],['team','people working together'],['challenge','a difficult task'],['strategy','a plan for success'],['immersive','making you feel deeply involved']],
  case:['Design a game','A small studio wants to create a game that new players can learn quickly.','Rules','Rewards','Difficulty','What would you change to make it enjoyable?'],
  practice:['Player choices','Imagine two players: one loves competition, one prefers exploring.','Solo play','Team play','Open-world exploration','How can one game suit both players?'],
  role:['Pitch your game','You are a game designer. Lukas is a potential investor.','Describe the world','Explain the main challenge','Choose two features','Why would people want to play it?'],
  end:['Your ideal game','Think about what makes games worth playing.','One feature','One skill','One drawback','What would you improve in your favourite game?']
 },
 'gender-roles':{
  intro:['Expectations and choices','Societies often have expectations about work, family and personal choices.','Individual freedom','Tradition','Equal opportunities','When do expectations become unfair?'],
  vocab:[['role','a position or function'],['choice','an option someone selects'],['fair','reasonable and just'],['expectation','a belief about what should happen'],['stereotype','an oversimplified belief about a group'],['equal opportunity','the same chance to participate'],['bias','an unfair preference or judgement'],['social norms','shared expectations in a society']],
  case:['Two qualified applicants','Two fictional applicants have identical qualifications. An employer assumes one is better suited because of a stereotype.','Qualifications','Experience','Fair criteria','How should the employer make the decision?'],
  practice:['Work and family','Imagine a couple negotiating how to share household responsibilities.','Time','Preferences','Fairness','How could they reach an agreement without assumptions?'],
  role:['Design a fair policy','You and Lukas are colleagues discussing a workplace policy.','Equal access','Flexible arrangements','Transparent criteria','Propose a policy and defend it against a counterargument.'],
  end:['Rethinking expectations','Consider one way expectations can affect choices.','A useful norm','A harmful assumption','A possible change','What distinction is important to you?']
 },
 'art-lab':{
  intro:['Who controls a work of art?','An artist and a patron may have very different ideas.','Artistic freedom','The commission','Public reaction','Who should have the final say?','/webilang-art-lab/assets/rivera-1.jpg'],
  vocab:[['painting','a picture made with paint'],['artist','someone who creates art'],['idea','a thought or concept'],['freedom','the ability to make choices'],['patron','someone who supports an artist'],['commission','a request to create a work'],['censorship','restriction of expression'],['compromise','an agreement involving concessions']],
  case:['Rivera and Rockefeller','A commissioned mural led to a disagreement between the artist and sponsor.','The artist’s message','The patron’s wishes','The audience','What might each side argue?','/webilang-art-lab/assets/rivera-5.jpg'],
  practice:['A difficult decision','Imagine a sponsor demands a change to an artwork after seeing it.','Keep the original','Change part of the work','End the commission','What would you do as the artist, and why?'],
  role:['Artist and patron','You are the artist. Lukas is the patron.','Explain your idea','Listen to the objection','Offer a compromise','Can you reach a solution without losing your main message?'],
  end:['Art and responsibility','Reflect on the tension between freedom and funding.','The artist','The sponsor','The public','What should a fair commission agreement include?']
 },
 'art-value':{
  intro:['Is art worth its price?','A painting can have artistic, personal and market value.','Beauty','Rarity','History','Which kind of value is most important?'],
  vocab:[['price','the amount paid'],['value','importance or worth'],['rare','uncommon'],['collector','someone who collects objects'],['auction','a sale to the highest bidder'],['provenance','documented ownership history'],['scarcity','limited availability'],['perceived value','worth as judged by others']],
  case:['Two auction records','Salvator Mundi sold for $450,312,500 in 2017. Comedian sold for $6.24 million in 2024. These are historical auction prices.','The artist','The story','The buyer','Why could people pay so much for very different works?'],
  practice:['Three kinds of value','Imagine a painting you love that has little market value.','Personal','Artistic','Market','Can a work be priceless to you but inexpensive to buy?'],
  role:['You are the collector','You have a fictional $1 million budget.','Signed print: $600,000','Emerging artist: $250,000','Installation: $400,000','Choose your purchases and justify the trade-offs.'],
  end:['What makes art valuable?','Return to the distinction between price and value.','One argument','One counterargument','Your conclusion','Does price reveal more about the artwork or the buyer?']
 },
 happiness:{
  intro:['Ambition and contentment','Imagine a scale from 1 to 10 for life satisfaction.','Personal goals','Everyday pleasures','Relationships','Can a person be ambitious and content at the same time?','/happiness-c1/happiness-hero.webp'],
  vocab:[['happy','feeling pleasure or satisfaction'],['goal','something you want to achieve'],['enough','as much as you need'],['habit','something you do regularly'],['contentment','a sense of being satisfied'],['strive for','work hard to achieve'],['hedonic adaptation','getting used to changes in pleasure or circumstances'],['baseline','a starting or typical level']],
  case:['The next milestone','Imagine someone achieves a goal, feels pleased for a while, and soon starts chasing the next milestone.','A temporary boost','New expectations','An everyday baseline','What might help them enjoy the achievement for longer?'],
  practice:['Three cycles of striving','Consider three fictional patterns of pursuing satisfaction.','Buying something new','Achieving the next goal','Working beyond one’s limits','Which pattern seems most difficult to escape, and why?'],
  role:['A conversation with a friend','A fictional friend believes the next achievement will make them happy permanently.','Listen to the argument','Offer another perspective','Suggest a realistic change','How can you offer advice without dismissing their ambition?'],
  end:['A more nuanced view','Reflect on the balance between striving and satisfaction.','A useful goal','An everyday source of joy','A qualification','Is pursuing happiness itself an obstacle to happiness?']
 },
 'russian-transport':{
  intro:['Как добраться?','Вы приехали в новый город.','Автобус','Метро','Поезд','Какой транспорт вы выбираете и почему?','/russian-unscripted/assets/transport-hero.webp'],
  vocab:[['автобус','городской транспорт'],['поезд','транспорт по железной дороге'],['билет','документ для поездки'],['остановка','место, где останавливается автобус'],['пересадка','переход на другой транспорт'],['маршрут','путь из одного места в другое'],['расписание','время отправления и прибытия'],['удобство','то, что делает поездку комфортной']],
  case:['Поездка в незнакомом городе','Вы на вокзале. Вам нужно доехать до гостиницы.','Найдите остановку','Уточните маршрут','Купите билет','Что вы спросите у прохожего?'],
  practice:['Сравните транспорт','У вас есть выбор транспорта, но время ограничено.','Метро','Автобус','Такси','Что быстрее, удобнее и дешевле?'],
  role:['В кассе','Вы пассажир. Лукас работает в кассе.','Уточните время','Спросите цену','Выберите билет','Как вы объясните, куда хотите поехать?'],
  end:['Ваш маршрут','Вспомните, как объяснить поездку по городу.','Место отправления','Пересадка','Место назначения','Как вы добираетесь до любимого места?']
 },
 'russian-introductions':{
  intro:['Давайте познакомимся','Вы впервые встретились с новым человеком.','Имя','Город','Интересы','Что вы расскажете о себе?'],
  vocab:[['имя','как зовут человека'],['город','место, где живут люди'],['работа','то, чем человек занимается'],['учёба','процесс обучения'],['увлечение','любимое занятие'],['знакомство','первая встреча'],['общие интересы','занятия, которые нравятся обоим'],['впечатление','мнение после встречи']],
  case:['Первая встреча','Вы на международном мероприятии и хотите завести разговор.','Поздоровайтесь','Спросите имя','Найдите общую тему','Как начать разговор вежливо?'],
  practice:['Найдите общий интерес','Представьте двух людей с разными увлечениями.','Музыка','Спорт','Путешествия','Какие вопросы помогут познакомиться?'],
  role:['Новый знакомый','Лукас — человек, с которым вы только что познакомились.','Представьтесь','Задайте вопрос','Расскажите о себе','Можете ли вы найти общий интерес?'],
  end:['После знакомства','Вспомните, что вы узнали о собеседнике.','Имя','Интересы','Общая тема','Как продолжить разговор?']
 }
};
const counts={A1:3,A2:4,B1:5,B2:6,C1:7,C2:8};
function freeDeck(title){return {
 intro:[title,'Start with a personal connection to this topic.','An experience','An opinion','A question','What interests you most about this topic?'],
 vocab:[['like','enjoy'],['prefer','like one option more'],['because','introduce a reason'],['example','something that illustrates an idea'],['agree','have the same opinion'],['suggest','offer an idea'],['perspective','a way of seeing something'],['trade-off','giving up one benefit to gain another']],
 case:['Explore a situation','Imagine a real-life situation connected to '+title+'.','Who is involved?','What is the problem?','What could happen?','Describe the situation and explain your view.'],
 practice:['Discuss '+title,'Consider two possible opinions on the topic.','Your view','Another view','An example','What supports your view?'],
 role:['Speaking challenge','Ask Lukas a question about '+title+'. Then explain your position.','Ask','Listen','Respond','How would you explain your opinion to someone new to the topic?'],
 end:['Reflection','Think about the discussion on '+title+'.','One new expression','One insight','One follow-up question','What would you like to explore next?']
}}
function makeSlide(x,id,plan){
 const [title,lead,...rest]=x;const items=rest.slice(0,3),question=rest[3],image=rest[4];
 const support=plan.language==='ru'?(plan.level==='A1'||plan.level==='A2'?'Начните с простой фразы.':'Приведите пример и объясните свою точку зрения.'):(plan.level==='A1'||plan.level==='A2'?'Start with one sentence: I think… because…':plan.level==='B1'?'Support your answer with an example.':'Consider an alternative view and justify your conclusion.');
 return {id,title,lead,items,question,image,support,content:[lead,...items,question,support].filter(Boolean).join('\n')};
}
function build(plan){
 if(!plan||!counts[plan.level])return [];
 const source=decks[plan.id]||freeDeck(plan.title);
 const ru=plan.language==='ru',words=source.vocab.slice(0,counts[plan.level]),vocab={id:'p2',title:ru?'Лексика в контексте':'Language in context',lead:ru?'Выберите выражение, откройте значение и употребите его в предложении.':'Choose an expression, reveal its meaning, then use it in your own sentence.',words,question:ru?'Какое выражение вы можете употребить сейчас?':'Which expression could you use in a sentence?',content:words.map(x=>x.join(' — ')).join('\n')};
 return [makeSlide(source.intro,'p1',plan),vocab,makeSlide(source.case,'p3',plan),makeSlide(source.practice,'p4',plan),makeSlide(source.role,'p5',plan),makeSlide(source.end,'p6',plan)];
}
const api={build};
if(typeof module!=='undefined')module.exports=api;else root.WebilangLukasPresentation=api;
})(typeof window!=='undefined'?window:null);
