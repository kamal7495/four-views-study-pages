/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'sentence',short:'Sentences',title:`Build a clear sentence`,
 body:[
  `A strong sentence names who does what: subject, verb, then the object or detail. Put the doer and the action early, and give each sentence one main idea.`,
  `Two habits weaken sentences. Passive voice hides the doer ("a decision was taken"), and abstract nouns replace verbs ("the decision about the release" instead of "we decided to release"). Turn them back into verbs.`],
 pairs:[
  [`[[There are many problems that were found by us]] in the module.`,`[[We found several problems]] in the module.`,`Name the doer, use the active voice, and drop the empty opener "There are".`],
  [`[[The decision about the release was taken by management.]]`,`[[Management decided to postpone the release.]]`,`Turn the noun "decision" back into the verb "decided".`],
  [`[[It is important to note that the testing is being done by the QA team.]]`,`[[The QA team is testing it.]]`,`Cut the lead-in. The point is the fact itself.`]],
 analogy:`A sentence is a function call. The subject is the caller, the verb is the function, and the object is the argument. Keep the signature simple, and a reader can parse it on the first pass.`,
 say:`Who does what? Say that first, in the active voice, with a real verb.`},

{id:'tenses',short:'Tenses',title:`Tenses that matter most at work`,
 body:[
  `The pair that causes the most trouble is the past simple and the present perfect. Use the past simple when the time is finished and named: yesterday, last week, in 2019. Use the present perfect ([[have/has + past participle]]) when there is no finished time, or when the period is still running: since, for, so far, this week, already, yet.`,
  `Also remember that state verbs such as know, understand, want, prefer and belong are normally not used in the continuous form.`],
 pairs:[
  [`I [[have completed]] the migration yesterday.`,`I [[completed]] the migration yesterday.`,`A finished time word like "yesterday" needs the past simple.`],
  [`I [[am working]] here since 2019.`,`I [[have worked]] here since 2019. (or: I [[have been working]] here since 2019.)`,`A situation that started in the past and continues now uses the present perfect with "since" or "for".`],
  [`I [[am knowing]] the answer.`,`I [[know]] the answer.`,`State verbs do not take the continuous form.`],
  [`We [[finished]] three modules so far.`,`We [[have finished]] three modules so far.`,`"So far" means the period is not over, so use the present perfect.`]],
 analogy:`Past simple is an event with a timestamp. Present perfect is an event whose result is still visible in the current state, like a side effect you can observe right now.`,
 say:`Finished and named time: past simple. Connected to now, or time not named: present perfect.`},

{id:'agreement',short:'Agreement',title:`Agreement and uncountable nouns`,
 body:[
  `The verb must match its subject, not the nearest noun. Find the head noun: in "the list of defects", the subject is "list". Words like each, every, either and neither take a singular verb.`,
  `Uncountable nouns have no plural form and no "a": information, advice, feedback, equipment, knowledge, software, research, news. Count them with a unit: a piece of information, an item of feedback.`],
 pairs:[
  [`I need some [[informations]] about the issue.`,`I need some [[information]] about the issue.`,`Information is uncountable: no -s, no "a".`],
  [`The list of defects [[are]] long.`,`The list of defects [[is]] long.`,`The subject is "list", not "defects".`],
  [`Each of the engineers [[have]] a laptop.`,`Each of the engineers [[has]] a laptop.`,`"Each" is singular.`],
  [`The number of bugs [[have]] increased.`,`The number of bugs [[has]] increased. A number of bugs [[have]] been fixed.`,`"The number of" is singular. "A number of" means "several" and takes a plural verb.`],
  [`Thanks for your [[valuable feedbacks]].`,`Thanks for your [[valuable feedback]].`,`Feedback is uncountable.`]],
 analogy:`Agreement is type checking: the verb's number must match the subject's. Uncountable nouns are like a scalar with no array form, so they cannot be pluralized.`,
 say:`Find the real subject, then match the verb. Information, advice and feedback never take an s.`},

{id:'articles',short:'Articles',title:`Articles: a, an, the, and none`,
 body:[
  `Use [[a/an]] for one of many, or for a thing mentioned the first time. Use [[the]] when both of you know which one: it was mentioned before, it is unique, or the context makes it obvious. Use no article for general plural and uncountable nouns, and for languages, most places and many fixed phrases.`,
  `Choose a or an by sound, not spelling: an hour, an MBA, a university, a one-time fix.`],
 pairs:[
  [`I sent [[mail]] to [[client]].`,`I sent [[an email]] to [[the client]].`,`A singular countable noun needs an article or another determiner such as my or this.`],
  [`We use [[the Java]] for [[backend]].`,`We use [[Java]] for [[the backend]].`,`Languages are general, so no article. "The backend" is the specific part we both know.`],
  [`She is [[an]] university graduate.`,`She is [[a]] university graduate.`,`"University" starts with a "y" sound, so use a.`],
  [`Please send me [[updated document]] after [[meeting]].`,`Please send me [[the updated document]] after [[the meeting]].`,`Both are specific and known to the reader.`]],
 analogy:`"A" creates a new instance, "the" refers to an existing known object, and no article names the general type. First mention is a declaration, and later mentions are references.`,
 say:`New or one of many: a. Known to both of us: the. General idea, plural or uncountable: nothing.`},

{id:'prepositions',short:'Prepositions',title:`Prepositions and fixed pairs`,
 body:[
  `Many verbs, adjectives and nouns come with a fixed preposition. Learn them as one unit, the way you learn a method name. Some verbs take no preposition at all: discuss, reach, contact, emphasize, enter.`,
  `After a preposition, use a noun or an -ing form: "look forward to meeting you", "interested in joining", "responsible for testing".`],
 pairs:[
  [`Let us [[discuss about]] the plan.`,`Let us [[discuss]] the plan.`,`"Discuss" takes a direct object. No "about".`],
  [`I am looking forward [[to meet]] you.`,`I am looking forward [[to meeting]] you.`,`Here "to" is a preposition, so an -ing form follows.`],
  [`It [[depends of]] the load.`,`It [[depends on]] the load.`,`Fixed pairs must be learned together.`],
  [`We will [[reach to]] the office by nine.`,`We will [[reach]] the office by nine. (or: [[arrive at]] the office)`,`"Reach" takes a direct object. "Arrive" takes "at" or "in".`],
  [`She is good [[in]] data modelling.`,`She is good [[at]] data modelling.`,`good at, interested in, afraid of, responsible for.`]],
 analogy:`Fixed prepositions are API signatures. You cannot swap one for another, however similar the meaning looks. You memorize the full call, not the parts.`,
 say:`Learn the verb together with its preposition, and after a preposition use a noun or an -ing form.`},

{id:'vocab',short:'Better words',title:`Synonyms and sharper phrasing`,
 body:[
  `Swap vague words for specific ones, and replace "very + adjective" with one stronger adjective. Prefer a verb that says exactly what happened over a weak verb plus a noun.`,
  `Synonyms are not interchangeable. Check the register (formal or casual) and the words that usually go with it: you make a decision, take a decision in some varieties, but you do not "do a decision". When unsure, search the phrase in quotation marks and see how often it appears.`],
 pairs:[
  [`It is a [[very good]] design.`,`It is a [[robust]] / [[well-structured]] / [[elegant]] design.`,`Pick the quality you mean: strong, clear, simple.`],
  [`This is [[very important]].`,`This is [[critical]] / [[essential]] / [[a priority]].`,`One precise word beats an intensifier.`],
  [`We have [[a lot of]] defects.`,`We have [[numerous]] / [[a large number of]] defects. (spoken: [[plenty of]])`,`"A lot of" is fine in speech. Reports usually prefer a more formal choice.`],
  [`This will [[help]] the team.`,`This will [[support]] / [[enable]] / [[speed up]] the team.`,`Say how it helps.`],
  [`The chart [[shows]] growth.`,`The chart [[illustrates]] / [[indicates]] / [[confirms]] growth.`,`Indicate suggests a signal. Confirm adds certainty.`],
  [`I [[think]] it will fail.`,`I [[expect]] / [[suspect]] / [[am concerned]] it will fail.`,`Each one shows a different level of certainty.`]],
 analogy:`Synonyms are overloaded methods with slightly different contracts. They look similar, but the right one depends on the caller's context, not on length or novelty.`,
 say:`Replace "very + adjective" with one stronger word, and check that the new word fits the phrase around it.`},

{id:'connect',short:'Linking',title:`Linking ideas and punctuation`,
 body:[
  `Connectors show how ideas relate: contrast (however, although, whereas), cause (because, so, as a result), addition (in addition, also), sequence (first, then, finally), example (for instance), summary (overall, in short).`,
  `Three common faults: a comma splice (two full sentences joined by only a comma), using "although" and "but" together, and a "because" clause left alone as if it were a sentence.`],
 pairs:[
  [`The build failed[[,]] we reverted the change.`,`The build failed[[, so]] we reverted the change.`,`A comma alone cannot join two full sentences. Add a conjunction, or use a period.`],
  [`[[Although]] the fix is simple, [[but]] it needs testing.`,`[[Although]] the fix is simple, it needs testing. (or: The fix is simple, [[but]] it needs testing.)`,`Use one contrast word, not two.`],
  [`The release is delayed. [[Because the tests failed.]]`,`The release is delayed [[because the tests failed]].`,`A "because" clause cannot stand on its own.`],
  [`The plan is good. [[However it]] needs approval.`,`The plan is good[[; however, it]] needs approval. (or: The plan is good. [[However, it]] needs approval.)`,`"However" needs a comma after it, and a semicolon or period before it.`]],
 analogy:`Connectors are the control-flow keywords of writing: if, else, then, because. A comma splice is a missing statement terminator, since the parser cannot tell where one statement ends.`,
 say:`Say how two ideas relate with one connector, and never join two full sentences with just a comma.`},

{id:'tone',short:'Tone',title:`Tone, politeness and clear phrases`,
 body:[
  `The same request can sound blunt, neutral or formal. Soften requests with could, would and a deadline, and state the exact action you need.`,
  `Some phrases are common in some workplaces but confuse colleagues elsewhere. Prefer wording that is understood everywhere: "reply" instead of "revert", a specific request instead of "do the needful", and "move earlier" instead of "prepone".`],
 pairs:[
  [`[[Kindly revert]] by end of day.`,`[[Could you please reply]] by end of day?`,`In most varieties of English "revert" means to go back to an earlier state. "Reply" is clear everywhere.`],
  [`Please [[do the needful]].`,`Please [[send me the signed form by Friday]].`,`Say the specific action.`],
  [`The meeting is [[preponed]] to 3 pm.`,`The meeting has been [[moved earlier]], to 3 pm.`,`"Prepone" is not widely understood outside South Asia.`],
  [`[[Send me]] the file.`,`[[Could you send me]] the file when you have a moment?`,`Soften a request with could or would.`],
  [`[[You are wrong.]]`,`[[I see it differently.]] Could we check the numbers together?`,`Disagree with the idea, not the person.`]],
 analogy:`Tone is serialization for a specific client. The data is the same, but an audience of seniors, peers or customers needs a different format.`,
 say:`Ask for one specific action, with a deadline, in a form that every reader will understand.`},

{id:'speaking',short:'Speaking',title:`Speaking clearly and confidently`,
 body:[`Spoken English needs structure more than perfect grammar. For most answers, use four short parts, often called PREP:`],
 steps:[
  `[[Point]]: answer in one sentence.`,
  `[[Reason]]: say why, in one sentence.`,
  `[[Example]]: give one specific case, with a number if you can.`,
  `[[Point]]: repeat the takeaway in a few words.`],
 after:[
  `Replace fillers (um, like, you know, basically) with a short silence. Signpost long answers: "There are three points." Stress the important words and let the others be quick. To practise, record yourself for one minute, listen once, and fix one thing. Shadowing, which means repeating a short clip right after the speaker, trains rhythm and pronunciation.`],
 pairs:[
  [`[[Um, so basically, like,]] I worked on, you know, the migration.`,`I [[led the migration]]. It moved forty services to the new platform in six weeks.`,`Lead with the point and replace fillers with a pause.`],
  [`[[I did not understand your question.]]`,`[[Could you clarify what you mean by "scope"?]]`,`Ask about the specific part.`],
  [`[[Any questions?]]`,`[[What would you like me to go through again?]]`,`An open question invites a real answer.`],
  [`[[Does it make sense?]]`,`[[Shall I give an example?]]`,`Offer help instead of checking the listener.`]],
 analogy:`A good spoken answer is like a well-designed API response: status first, then details. A pause is a flush, giving the listener time to read the output.`,
 say:`Point, reason, example, point. Short sentences, a pause instead of a filler, and the key word stressed.`},

{id:'conditionals',short:'If and modals',title:`Conditionals and modal verbs`,
 body:[
  `Conditionals connect a condition to a result. Use the first conditional (if + present, will + verb) for real future possibilities, and the second conditional (if + past, would + verb) for unlikely or imagined ones. Do not put "will" or "would" in the "if" part.`,
  `Modal verbs set how strong a statement is: must and have to for obligation or a firm conclusion, should for advice, might and could for possibility, and could or would for polite requests. Pick the one that matches how sure, or how polite, you need to be.`],
 pairs:[
  [`If the build [[will fail]], we will roll back.`,`If the build [[fails]], we [[will roll back]].`,`No "will" after "if" in a first conditional.`],
  [`If I [[would have]] more time, I would refactor it.`,`If I [[had]] more time, I [[would refactor]] it.`,`Second conditional: past tense after "if", "would" in the result.`],
  [`You [[must probably]] restart the server.`,`You [[should]] restart the server. (or: You [[might need to]] restart the server.)`,`"Must" is strong. Choose the modal that matches your certainty.`],
  [`[[Can you send]] me the logs?`,`[[Could you send]] me the logs?`,`"Could" makes the request softer and more polite.`]],
 analogy:`A conditional is an if-statement: the condition takes present or past tense, and the result branch carries "will" or "would". Modals are confidence levels attached to a statement.`,
 say:`No "will" or "would" after "if". Match the modal to how sure or how polite you need to be.`}
];

/* ---------- REWRITE data ---------- */
var STEPS=[
{title:`Diagnose the draft`,
 what:`Here is a rough status email. Read it as a colleague in another country would, and mark anything that is unclear, ungrammatical or abrupt. Fix one kind of problem per pass, the way you would fix one class of defect per commit.`,
 versions:[{label:`Rough draft, problems marked`,text:`Hi sir,

I [[am working]] on the payment module [[since]] last week. I [[have fixed]] the bugs yesterday, but still some [[informations are]] pending from the client so we cannot proceed. There are [[many problem]] also in testing.

[[Kindly do the needful and revert back asap.]]`}],
 hood:`Diagnosis first prevents random rewriting. Here the issues fall into groups: tense (am working since, have fixed yesterday), an uncountable noun (informations), plural (many problem), vague wording (some information, many problem), and an unclear, abrupt request (do the needful, revert back).`},

{title:`Fix the grammar`,
 what:`First pass: grammar only. Do not change the meaning yet.`,
 versions:[{label:`After pass 1: tenses, agreement, plural`,text:`Hi sir,

I [[have been working]] on the payment module since last week. I [[fixed]] the bugs yesterday, but some [[information is]] still pending from the client, so we cannot proceed. There are [[many problems]] in testing [[as well]].

Kindly do the needful and revert back asap.`}],
 hood:`"Since last week" continues until now, so use the present perfect continuous. "Yesterday" is a finished time, so use the past simple. "Information" is uncountable, so it takes "is". "Many" needs a plural noun. A comma before "so" joins two full clauses correctly.`},

{title:`Lead with the point`,
 what:`Second pass: structure. Put the status in the first sentence, one idea per sentence, and say what is blocking you.`,
 versions:[{label:`After pass 2: status first`,text:`Hi sir,

[[The payment module is on track, with one blocker.]] We have been waiting for information from the client since Monday, so we cannot start integration testing. [[In the meantime,]] I fixed the bugs from last week's review, but several test cases still fail.

Kindly do the needful and revert back asap.`}],
 hood:`A busy reader learns the answer from the first sentence. Writing the point first is the same as returning the status code before the response body. The sentences are now short, active, and each carries one idea.`},

{title:`Replace vague words`,
 what:`Third pass: precision. Swap general words for exact ones, and add numbers where you have them.`,
 versions:[{label:`After pass 3: specific words`,text:`Hi sir,

The payment module is on track, with one blocker. We have been waiting for [[the API specification]] from the client since Monday, so we cannot start integration testing. In the meantime, I fixed [[the five defects]] from last week's review, but [[three test cases]] still fail.

Kindly do the needful and revert back asap.`}],
 hood:`"Some information" became "the API specification". "The bugs" became "the five defects". "Several test cases" became "three test cases". Specific words let the reader act without asking a follow-up question.`},

{title:`Connect the ideas`,
 what:`Fourth pass: show how the ideas relate, using the right connector for contrast, cause and sequence.`,
 versions:[{label:`After pass 4: connectors`,text:`Hi sir,

The payment module is on track, [[but]] one blocker remains. We have been waiting for the API specification from the client since Monday, [[so]] we cannot start integration testing. [[Meanwhile]], I fixed the five defects from last week's review[[. However,]] three test cases still fail[[, and I am investigating them]].

Kindly do the needful and revert back asap.`}],
 hood:`"But" shows contrast, "so" shows result, "meanwhile" shows two things at the same time, and "however" introduces a new problem. Each connector tells the reader how to relate the sentence to the previous one. "However" gets a comma, and it starts a new sentence.`},

{title:`Fix the tone and the request`,
 what:`Fifth pass: remove phrases that confuse or sound abrupt, and make one clear, polite request with a date.`,
 versions:[{label:`After pass 5: tone`,text:`Hi[[,]]

The payment module is on track, but one blocker remains. We have been waiting for the API specification from the client since Monday, so we cannot start integration testing. Meanwhile, I fixed the five defects from last week's review. However, three test cases still fail, and I am investigating them.

[[Could you please ask the client to send the specification by Thursday? Then we can start integration testing on Friday.]]`}],
 hood:`"Kindly do the needful and revert back asap" gave no action and no date. The new request says who does what by when, and why it matters. "Could you please" softens the request, and the reason ("Then we can start") makes it easy to agree.`},

{title:`Make it speakable`,
 what:`Sixth pass: the same message for a daily stand-up. Spoken English needs shorter sentences and signposts.`,
 versions:[{label:`Spoken version for a stand-up`,text:`Quick update on payments. [[Two points.]]

[[First,]] the module is on track, but we are blocked. We are waiting for the API specification from the client.

[[Second,]] I fixed five defects. Three test cases still fail, and I am looking into them.

[[One request:]] could you ask the client to send the specification by Thursday?`}],
 hood:`Listeners cannot re-read, so the speaker does the structuring: "two points", "first", "second", "one request". Short sentences leave room to breathe, and numbers are stressed.`,
 run:{label:`Practice aloud`,cmd:`Read it aloud twice at a normal pace. Pause at every full stop instead of saying "um". Stress the key words: payments, blocked, five, three, Thursday. Record it once and listen for one thing to improve.`}},

{title:`Final check`,
 what:`Read the final written version aloud once. Cut anything that does not change what the reader will do.`,
 versions:[{label:`Final email`,text:`Hi,

The payment module is on track, but one blocker remains. We have been waiting for the API specification from the client since Monday, so we cannot start integration testing. Meanwhile, I fixed the five defects from last week's review. However, three test cases still fail, and I am investigating them.

Could you please ask the client to send the specification by Thursday? Then we can start integration testing on Friday.

Thanks`}],
 hood:`The final version is shorter in effect and longer in information. It has the status, the blocker, the progress, the problem and one request, all in plain, correct English that anyone can understand.`,
 run:{label:`Checklist for any message`,cmd:`1. Does the first sentence give the point?
2. Is every verb tense matched to its time word?
3. Are the articles, plurals and prepositions right?
4. Are there specific words and numbers instead of vague ones?
5. Is the request polite, specific and dated?
6. Does it sound natural when read aloud?`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'better-english-q-01',short:`Past simple and present perfect`,
 q:`Which sentence is correct?`,
 opts:[`I have met the client yesterday.`,`I met the client yesterday.`,`I am meeting the client yesterday.`,`I meet the client yesterday.`],ans:1,
 exp:`"Yesterday" is a finished time, so use the past simple: "I met". The present perfect is used when no finished time is named, as in "I have met the client."`},
{id:'better-english-q-02',short:`Uncountable nouns`,
 q:`Which sentence is correct?`,
 opts:[`The informations are in the folder.`,`The information are in the folder.`,`The information is in the folder.`,`The informations is in the folder.`],ans:2,
 exp:`"Information" is uncountable. It has no plural form and takes a singular verb. Use "a piece of information" to count it.`},
{id:'better-english-q-03',short:`The number of and a number of`,
 q:`Choose the correct pair: "The number of defects [[___]] fallen, but a number of customers [[___]] still complaining."`,
 opts:[`has / are`,`have / is`,`has / is`,`have / are`],ans:0,
 exp:`"The number of defects" is singular, so "has". "A number of customers" means "several customers", so it takes a plural verb: "are".`},
{id:'better-english-q-04',short:`Articles`,
 q:`Choose the correct pair: "She works as [[___]] engineer at [[___]] university."`,
 opts:[`an / a`,`a / an`,`an / an`,`the / the`],ans:0,
 exp:`Use "an" before the vowel sound in "engineer" and "a" before the "y" sound in "university". Choose by sound, not by spelling.`},
{id:'better-english-q-05',short:`Verbs without prepositions`,
 q:`Which sentence is correct?`,
 opts:[`We discussed about the plan.`,`We discussed the plan.`,`We discussed on the plan.`,`We discussed of the plan.`],ans:1,
 exp:`"Discuss" takes a direct object and no preposition. "We had a discussion about the plan" is also correct, because the noun does take "about".`},
{id:'better-english-q-06',short:`Look forward to`,
 q:`Which sentence is correct?`,
 opts:[`I look forward to see you.`,`I look forward to seeing you.`,`I look forward for seeing you.`,`I look forward at seeing you.`],ans:1,
 exp:`In "look forward to", the word "to" is a preposition, so it is followed by a noun or an -ing form.`},
{id:'better-english-q-07',short:`Comma splice`,
 q:`Which sentence is punctuated correctly?`,
 opts:[`The build failed, we reverted the change.`,`The build failed so, we reverted the change.`,`The build failed, so we reverted the change.`,`The build failed so we, reverted the change.`],ans:2,
 exp:`Two full sentences cannot be joined by only a comma. Add a conjunction such as "so", or use a period or semicolon.`},
{id:'better-english-q-08',short:`Polite and clear requests`,
 q:`Which request is best for a first email to a senior colleague in another country?`,
 opts:["Do the needful and revert back to me by Friday.","Send me the report now, I need it for the meeting.","Could you please send me the report by Friday?","Kindly revert with the report at the earliest, ASAP."],ans:2,
 exp:`It is polite, specific, dated and understood everywhere. "Do the needful" gives no action, "revert" is easily misunderstood, and a bare command sounds abrupt.`},
{id:'better-english-q-09',short:`Sharper phrasing`,
 q:`Which phrase best replaces "a lot of problems" in a formal report?`,
 opts:[`numerous issues`,`lots problems`,`much problems`,`a lot problems`],ans:0,
 exp:`"Numerous issues" is formal, specific and grammatical. "Problems" is countable, so "much" is wrong, and "a lot of" needs "of".`},
{id:'better-english-q-10',short:`Answer first`,
 q:`An interviewer asks, "What is your biggest strength?" Which opening is strongest?`,
 opts:["Um, I think, maybe, I am a good team player, you know, and people say that too.","I break large problems into small, testable steps. For example, last quarter I ...","I have many strengths, so it is difficult to choose just one of them to talk about.","Everyone says I work hard, and I always stay late when the team needs me to."],ans:1,
 exp:`It answers in the first sentence and promises an example, which is the point-then-evidence structure. The others hedge, stall, or offer a claim with no proof.`},
{id:'better-english-q-11',short:`First conditional`,
 q:`Which sentence is correct?`,
 opts:[`If it will rain, we will cancel the event.`,`If it rains, we will cancel the event.`,`If it rained, we will cancel the event.`,`If it rains, we would cancel the event.`],ans:1,
 exp:`For a real future possibility, use the present tense after "if" and "will" in the result. "Will" does not go in the "if" part.`},
{id:'better-english-q-12',short:`Second conditional`,
 q:`Which sentence is correct?`,
 opts:[`If I would be the manager, I would approve it.`,`If I were the manager, I would approve it.`,`If I am the manager, I would approve it.`,`If I were the manager, I will approve it.`],ans:1,
 exp:`An imagined situation takes the past tense after "if" and "would" in the result. "Were" is the standard form for every subject here; "If I was" is common in speech.`},
{id:'better-english-q-13',short:`Modals of certainty`,
 q:`The server is not responding and its status light is off. Which sentence fits best?`,
 opts:[`It might be down.`,`It must be down.`,`It should be down.`,`It can be down.`],ans:1,
 exp:`"Must" expresses a firm conclusion drawn from evidence. "Might" is too weak for this evidence, and "should" would mean it is expected to be down.`},
{id:'better-english-q-14',short:`Make or do`,
 q:`Which phrase is natural?`,
 opts:[`do a mistake`,`make a mistake`,`take a mistake`,`give a mistake`],ans:1,
 exp:`We make a mistake, a decision, progress and a request. We do work, a task, a favour and our best. These pairs are fixed and are learned together.`},
{id:'better-english-q-15',short:`Since or for`,
 q:`Fill the gap: "I have been waiting [[___]] two hours."`,
 opts:[`since`,`for`,`from`,`during`],ans:1,
 exp:`"For" goes with a length of time (for two hours, for a week). "Since" goes with a starting point (since 9 am, since Monday).`},
{id:'better-english-q-16',short:`Affect vs effect`,q:`Which sentence uses affect and effect correctly?`,
 opts:["The delay effected the schedule, but the affect was small.","The delay affected the schedule, but the affect was small.","The delay effected the schedule, but the effect was small.","The delay affected the schedule, but the effect was small."],ans:3,
 exp:`Affect is usually the verb (to influence); effect is usually the noun (the result). The delay affected the schedule, and its effect was small.`}
];

/* ---------- FIX IT data ---------- */
var CASES=[
{id:'better-english-d-01',title:`Subject-verb agreement`,cap:`Email draft`,
 symptom:`The list of open defects [[are]] too long.`,
 opts:[`The list of open defects is too long.`,`The list of open defect are too long.`,`The lists of open defects is too long.`,`The list of open defects were too long.`],ans:0,
 exp:`The subject is "list", which is singular, so the verb is "is". "Defects" is only part of the phrase that describes the list.`},
{id:'better-english-d-02',title:`Tense with since`,cap:`Interview answer`,
 symptom:`I [[am working]] in this company [[since]] 2018.`,
 opts:["I have been working at this company since 2018.","I am working at this company from 2018 until now.","I worked at this company since 2018 and still do.","I was working at this company since 2018 onwards."],ans:0,
 exp:`A situation that began in 2018 and continues now takes the present perfect (continuous) with "since". Also say "at this company".`},
{id:'better-english-d-03',title:`Missing articles`,cap:`Chat message`,
 symptom:`I will send you [[updated document]] after [[meeting]].`,
 opts:["I will send you the updated document after the meeting.","I will send you an updated document after meeting today.","I will send you updated document after the meeting ends.","I will send you the updated documents after a meeting."],ans:0,
 exp:`Both nouns are specific and known to the reader, so each needs "the". A singular countable noun cannot stand alone.`},
{id:'better-english-d-04',title:`Extra prepositions`,cap:`Meeting invite`,
 symptom:`We should [[discuss about]] the budget and [[reach to]] a decision.`,
 opts:[`We should discuss about the budget and reach a decision.`,`We should discuss the budget and reach to a decision.`,`We should discuss the budget and reach a decision.`,`We should discuss on the budget and reach at a decision.`],ans:2,
 exp:`Both "discuss" and "reach" take a direct object and no preposition. You can also say "come to a decision".`},
{id:'better-english-d-05',title:`Wordy and vague`,cap:`Status report`,
 symptom:`[[Due to the fact that there are a lot of problems in the module, it is very difficult for us to make the delivery on time.]]`,
 opts:[`Because the module has numerous defects, we may miss the delivery date.`,`Due to the fact that the module has very many problems, delivery is very hard.`,`There are a lot of defects so the delivery is difficult to be on time.`,`The module has a lot of problems and the delivery on time is very difficult for us.`],ans:0,
 exp:`It is shorter, uses "because" instead of "due to the fact that", replaces "a lot of problems" with a precise phrase, and names the actual risk.`},
{id:'better-english-d-06',title:`Abrupt and unclear request`,cap:`Email`,
 symptom:`[[Do the needful and revert back to me ASAP.]]`,
 opts:["Could you please confirm by Friday whether the plan works for you?","Kindly revert back at the earliest and confirm whether the plan is fine.","Please do the needful immediately and let me know about the plan.","Revert ASAP on the plan so that we can proceed with the needful."],ans:0,
 exp:`It asks for one action, gives a deadline and is polite. The others are vague, abrupt, or use "revert" in a way many readers will not understand.`},
{id:'better-english-d-07',title:`Fillers and vague words`,cap:`As spoken in an interview`,
 symptom:`[[Um, so basically, like, I was, you know, working on the, um, migration thing and it was, like, good.]]`,
 opts:["I led the migration of forty services to the new platform, and we finished two weeks early.","I was working on the migration thing and it went good, we moved a lot of services over.","Basically I did the migration and it was really very good, everything went to the platform.","Um, I worked on migration, you know, and it was good, like forty services or something."],ans:0,
 exp:`It leads with a specific action, adds numbers as evidence, uses a real verb, and has no fillers. Take a short pause where you used to say "um".`}
];
