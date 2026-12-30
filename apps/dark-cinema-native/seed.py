import json
from pathlib import Path
source=(Path(__file__).resolve().parents[2]/"remote-ui/app.js").read_text("utf8")
def read(name):
    s=source.split("const "+name,1)[1].split("=",1)[1].split("].map",1)[0]
    return json.loads(s+"]")
out=[dict(id=key,title=name,sub=channel,group=group,source="youtube",poster="https://i.ytimg.com/vi/"+key+"/mqdefault.jpg") for key,name,channel,group in read("official")]
out+=[dict(id=key,title=name,sub=year,source="archive",poster="https://archive.org/services/img/"+key) for key,name,year in read("picks")]
Path("cinema/catalog.json").write_text(json.dumps(out,ensure_ascii=False),"utf8")
