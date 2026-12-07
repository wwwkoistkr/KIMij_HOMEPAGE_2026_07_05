"""대표 사진 3D 액자용 깊이 레이어 만들기 (2026-12-07)

대표 사진을 바꾼 뒤 3단 깊이(책장 < 인물 < 이름표)를 다시 쓰려면:
  pip install "rembg[cpu]" opencv-python-headless pillow numpy
  python scripts/make-portrait3d-layers.py 원본사진.jpg public/portrait3d YYYYMMDD
그다음 components/Portrait.tsx 의 LAYERS(src·bg·person·front 파일명)를 새 값으로 바꿉니다.
레이어가 없거나 src 가 다르면 사진 한 장으로 같은 3D 액자 효과만 적용됩니다.
"""
import os, sys
import cv2, numpy as np
from PIL import Image
from rembg import remove, new_session

src_path, out_dir, tag = sys.argv[1], sys.argv[2], sys.argv[3]
im = Image.open(src_path).convert('RGB'); src = np.array(im); H, W = src.shape[:2]
hum = np.array(remove(im, session=new_session('u2net_human_seg'), only_mask=True)).astype(np.float32) / 255
isn = np.array(remove(im, session=new_session('isnet-general-use'), only_mask=True)).astype(np.float32) / 255

hum_a = cv2.GaussianBlur(np.clip((hum - 0.15) / 0.7, 0, 1), (3, 3), 0)
# 이름표: 아래쪽(높이 80% 아래) 사물 중 인물이 아닌 가장 큰 덩어리
plate = isn.copy(); plate[: int(H * 0.8), :] = 0; plate[:, : int(W * 0.28)] = 0; plate[:, int(W * 0.745):] = 0
plate = np.clip(plate - hum * 1.5, 0, 1); pb = (plate > 0.5).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(pb)
pm = np.zeros((H, W), np.uint8)
if n > 1:
    keep = lab == (1 + np.argmax(st[1:, cv2.CC_STAT_AREA])); ys, xs = np.where(keep)
    cv2.fillConvexPoly(pm, cv2.convexHull(np.stack([xs, ys], 1).astype(np.int32)), 255)
plate_a = cv2.GaussianBlur(pm.astype(np.float32) / 255, (5, 5), 0)
# 배경: 인물·이름표 자리를 주변으로 메움
hole = cv2.dilate((((hum > 0.1) | (pm > 0)).astype(np.uint8) * 255), np.ones((15, 15), np.uint8))
small = cv2.resize(src, (W // 2, H // 2)); hs = cv2.resize(hole, (W // 2, H // 2))
inp = cv2.cvtColor(cv2.inpaint(cv2.cvtColor(small, cv2.COLOR_RGB2BGR), hs, 12, cv2.INPAINT_TELEA), cv2.COLOR_BGR2RGB)
inp = cv2.resize(inp, (W, H), interpolation=cv2.INTER_CUBIC)
hb = cv2.GaussianBlur(hole.astype(np.float32) / 255, (21, 21), 0)[..., None]
bg = (src * (1 - hb) + inp * hb).astype(np.uint8)

os.makedirs(out_dir, exist_ok=True)
Image.fromarray(bg).save(f'{out_dir}/bg_{tag}.webp', 'WEBP', quality=84, method=6)
Image.fromarray(np.dstack([src, (hum_a * 255).astype(np.uint8)])).save(f'{out_dir}/person_{tag}.webp', 'WEBP', quality=88, method=6)
Image.fromarray(np.dstack([src, (plate_a * 255).astype(np.uint8)])).save(f'{out_dir}/nameplate_{tag}.webp', 'WEBP', quality=90, method=6)
print('완료:', out_dir)
