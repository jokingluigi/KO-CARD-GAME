# 확정된 캐릭터를 게임에 넣을 명세를 만들고 to_game.py 를 부른다. togame.py 이름=번호=명세이름=고르신것 …
import json,subprocess,os,shutil,sys
M=json.load(open('/tmp/ko/mirror.json'))['tables']; R='docs/audio/ko-voice/requests/'
inv={'시작 대사 1':'introLineOne','시작 대사 2':'introLineTwo','고유 능력':'ABILITY','교대':'SWAP_IN','인사':'HELLO','감사':'THANKS','칭찬':'WELL_PLAYED','사과':'SORRY','실수':'OOPS','위협':'THREATEN','승리':'VICTORY','패배':'DEFEAT','헌터 에델바이스 카드 등장':'card-summonLine','헌터 에델바이스 카드 퇴장':'card-retireLine','상대별 승리 1':'MATCHUP:5e4a5a52-ef2c-4e1a-9b76-a4edc9f79e2c:VICTORY','상대별 승리 2':'MATCHUP:c52da37b-5e7a-4223-bcf3-73824c677534:VICTORY','상대별 승리 3':'MATCHUP:f7b087d8-3148-43d5-a634-a81d15c81721:VICTORY'}
CARD={'edelweiss':'0c41841a-94a2-47e8-875f-7db653828728'}
def finisher(c):
    q=c.get('questCondition') or {}; ids=[f.get('cardDefinitionId') for f in q.get('finisherChoices') or [] if f.get('cardDefinitionId')] or [(q.get('finisher') or {}).get('cardDefinitionId')]; return 'FINISHER:'+ids[0]
for a in sys.argv[1:]:
    n,k,slug,pick=a.split('='); c=[c for c in M['champions'] if c['name']==n][0]; out=f'/tmp/ko/game/{slug}'; shutil.rmtree(out,ignore_errors=True); os.makedirs(out); L=[]
    for x in json.load(open(f'/tmp/ko/act-{k}.json')):
        s=x.get('game') or inv.get(x['slot']) or finisher(c); subprocess.run(['ffmpeg','-v','error','-y','-i',x['file'],'-af','areverse,silenceremove=start_periods=1:start_threshold=-46dB,areverse,afade=t=in:d=0.005','-c:a','libmp3lame','-b:a','96k','-ac','1','-ar','44100',f"{out}/{s.replace(':','_')}.mp3"],check=True); L.append(dict(slot=s,line=x['line'],take=x['take']))
    spec=dict(slug=slug,name=n,ownerKind='CHAMPION',ownerId=c['id'],lines=L,chosen=pick)
    if slug in CARD: spec['cardId']=CARD[slug]
    json.dump(spec,open(f'{R}game-{slug}.json','w'),ensure_ascii=False,indent=1); print(subprocess.run(['python3','docs/audio/ko-voice/to_game.py',f'{R}game-{slug}.json',out],capture_output=True,text=True,check=True).stdout)
