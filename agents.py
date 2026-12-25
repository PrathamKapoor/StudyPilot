"""Two independent task agents. Their sole personalized input is the permitted packet."""
from practice import BANK,question
from carry import subject

LESSON_LABELS={
 'Hindi':{'guided example':'संकेत के साथ अभ्यास','independent check':'स्वतंत्र अभ्यास','challenge':'चुनौती'},
 'Marathi':{'guided example':'संकेतासह सराव','independent check':'स्वतंत्र सराव','challenge':'आव्हान'},
 'English':{'guided example':'Guided practice','independent check':'Independent check','challenge':'Challenge'}
}
def execute(role,task,packet):
    if role not in ('tutor','planner'):raise ValueError()
    topic=packet.get('topic') or subject(task)
    if topic not in BANK:return {'kind':'clarify','title':'Choose a study topic','text':'Which concept would you like to work on?'}
    action=packet.get('activity')
    if action not in ('guided example','independent check','challenge'):action=None
    if role=='tutor':
        level=action or 'guided example'
        q=question(topic,{'guided example':0,'independent check':1,'challenge':3}[level])
        language=packet.get('language','English')
        out={'kind':'exercise','title':LESSON_LABELS.get(language,LESSON_LABELS['English'])[level],
             'topic':topic,'prompt':q['prompt'],'options':q['options'],'question_id':q['id'],
             'personalized':bool(action),'language_note':'Exercise text is English in this research build.'}
        if level=='guided example':out['hint']=q['hint']
        return out
    days={'guided example':1,'independent check':3,'challenge':7}.get(action,1)
    steps={
        'guided example':['Read a worked example','Answer one question with a hint','Repeat without help'],
        'independent check':['Solve two questions without notes','Check errors','Schedule a follow-up'],
        'challenge':['Solve a transfer question without notes','Explain the reasoning','Schedule a delayed check']
    }.get(action,['Choose an exercise','Record the result if useful','Return for a review'])
    return {'kind':'plan','title':'Revision plan','topic':topic,'personalized':bool(action),
            'review_in_days':days,'steps':steps,**({'goal':packet['goal']} if 'goal' in packet else {})}
