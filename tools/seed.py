"""Regenerate fixture files only. Does not touch approved takes or call any API."""
import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'content'
def save(name,data):
    (root/name).write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
rows=[
('train','exhausted engine driver',.62,.95,['Chhuk chhuk, chhuk chhuk!','छुक छुक, छुक छुक।','Chhukk ... chhukk ... chhuk chhuk chhuk!']),
('rain','three whispering understudies',.24,0,['Tip tip, tap tap.','टिप टिप टप टप।','Pitter patter, pitter patter.']),
('bell','grand opera diva',.33,-.4,['Tang! Tang!','टन टन।','Dinnng ... dong!']),
('pigeon','ambitious extra',.38,.55,['Gutur goo!','गुटर गूँ, गुटर गूँ।','Grrr, coo coo!']),
('steps','late passenger',.32,-.85,['Tak tok, tak tok.','खट खट खट।','Tap ... tap ... tap tap!']),
('thunder','shy giant in tiny shoes',.28,.7,['Grrrrr ... boom!','गड़ गड़ धड़ाम!','Brrrum ... rum rum.']),
('clock','sleepy timekeeper',.2,-.6,['Tick tock.','टिक टिक।','Tik ... tak ... tik ... tak.']),
('wind','nervous whistler',.15,.4,['Whooosh.','हू ऊ ऊ।','Foooo ... shhhh.']),
('chai','platform regular',.42,-.6,['Chai, chai!','गरम चाय!','चाय ले लो, गरमा गरम चाय!']),
('announcer','dramatic station master',.75,0,['कृपया ध्यान दें।','यात्रीगण कृपया ध्यान दें।','May I have your attention, please?'])]
save('auditions.json',[dict(id=f'{a}-{i+1}',actor=a,text=t,kind='speech' if a in ('chai','announcer') else 'foley') for a,_,_,_,ts in rows for i,t in enumerate(ts)])
save('platform-zero.json',dict(title='Platform Zero',actors=[dict(id=a,personality=p,gain=g,pan=x,mute=False,solo=False) for a,p,g,x,_ in rows],
intro=[dict(at=s,actor=a,action=k) for s,a,k in [(0,'rain','loop'),(1,'clock','loop'),(2,'steps','approach'),(4,'chai','once'),(6,'bell','once'),(7,'pigeon','once'),(8,'train','passLeft'),(12,'announcer','once'),(15,'train','strike')]],
strike=[dict(actor=a,text=t) for a,t in [
('announcer','Ladies and gentlemen, due to extremely unfortunate circumstances, our train has forgotten how to make train noises.'),
('train','Bhai, main pichhle do ghante se chhuk-chhuk kar raha hoon. Meri bhi koi life hai!'),
('rain','Overtime ka paisa kaun dega?'),
('pigeon','Sir, main lead kar sakta hoon. Gutur goo.'),
]],miscast=[dict(actor=a,role=r,text=t) for a,r,t in [('thunder','shy','Sorry ... is this a good time to go BOOM?'),('train','stage fright',"I can't chhuk-chhuk under this much pressure."),('pigeon','leading actor','Platform zero. Take two. Main hoon hero!')]]))
