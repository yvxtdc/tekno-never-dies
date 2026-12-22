import numpy as np
from PIL import Image
import sys,glob,os
for f in sys.argv[1:]:
    a=np.asarray(Image.open(f).convert('RGB')).astype(np.float32)/255
    L=a@[.3,.59,.11]
    lo=np.array([14,8,38])/255; hi=np.array([130,104,200])/255
    o=lo+(hi-lo)*(L[...,None]**1.05)
    im=Image.fromarray((np.clip(o,0,1)*255).astype(np.uint8)); im.thumbnail((520,520))
    im.save('/home/claude/mock/v4/bg-'+os.path.basename(f),quality=78)
