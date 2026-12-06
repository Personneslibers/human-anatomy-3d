/**
 * anatomyNames.ts —— 解剖结构英文名 → 中文标准解剖学名词映射。
 * 覆盖 BodyParts3D / Z-Anatomy 衍生资产的 467 块肌肉/腱/筋膜与 201 块骨骼。
 * 未收录的名称回退为英文原名，保证不出现空白。
 */

const MUSCLE_BASE: Record<string, string> = {
  'abductor digiti minimi of foot': '小趾展肌',
  'abductor digiti minimi of hand': '小指展肌',
  'abductor hallucis': '拇展肌',
  'abductor pollicis brevis': '拇短展肌',
  'abductor pollicis longus': '拇长展肌',
  'adductor brevis': '短收肌',
  'adductor longus': '长收肌',
  'adductor magnus': '大收肌',
  'adductor minimus': '小收肌',
  'anconeus': '肘肌',
  'anterior layer of thoracolumbar fascia': '胸腰筋膜前层',
  'arytenoid cartilage': '杓状软骨',
  'brachialis': '肱肌',
  'brachioradialis': '肱肌',
  'calcaneal tendon': '跟腱',
  'coccygeus': '尾骨肌',
  'coracobrachialis': '喙肱肌',
  'corrugator supercilii': '皱眉肌',
  'cricothyroid': '环甲肌',
  'deep part of masseter': '咬肌深部',
  'deltoid': '三角肌',
  'depressor anguli oris': '降口角肌',
  'depressor labii inferioris': '降下唇肌',
  'diaphragm': '膈',
  'digastric': '二腹肌',
  'extensor carpi radialis brevis': '桡侧腕短伸肌',
  'extensor carpi radialis longus': '桡侧腕长伸肌',
  'extensor carpi ulnaris': '尺侧腕伸肌',
  'extensor digiti minimi': '小指伸肌',
  'extensor digitorum': '指伸肌',
  'extensor digitorum longus': '趾长伸肌',
  'extensor hallucis brevis': '拇短伸肌',
  'extensor hallucis longus': '拇长伸肌',
  'extensor indicis': '示指伸肌',
  'extensor pollicis brevis': '拇短伸肌',
  'extensor pollicis longus': '拇长伸肌',
  'external anal sphincter': '肛门外括约肌',
  'external intercostal muscle': '肋间外肌',
  'external oblique': '腹外斜肌',
  'fibularis brevis': '腓骨短肌',
  'fibularis longus': '腓骨长肌',
  'fibularis tertius': '第三腓骨肌',
  'first lumbrical of foot': '第一蚓状肌（足）',
  'first plantar interosseous of foot': '第一骨间足底肌',
  'flexor accessorius': '足底方肌',
  'flexor carpi radialis': '桡侧腕屈肌',
  'flexor digiti minimi brevis of foot': '小趾短屈肌',
  'flexor digiti minimi brevis of hand': '小指短屈肌',
  'flexor digitorum brevis': '趾短屈肌',
  'flexor digitorum longus': '趾长屈肌',
  'flexor digitorum profundus': '指深屈肌',
  'flexor digitorum superficialis': '指浅屈肌',
  'flexor hallucis longus': '拇长屈肌',
  'flexor pollicis brevis': '拇短屈肌',
  'flexor pollicis longus': '拇长屈肌',
  'flexor retinaculum of wrist': '腕屈肌支持带',
  'fourth lumbrical of foot': '第四蚓状肌（足）',
  'frontalis': '额肌',
  'gemellus inferior': '下孖肌',
  'gemellus superior': '上孖肌',
  'geniohyoid': '颏舌骨肌',
  'gluteus maximus': '臀大肌',
  'gluteus medius': '臀中肌',
  'gluteus minimus': '臀小肌',
  'gracilis': '股薄肌',
  'humeral head of flexor carpi ulnaris': '尺侧腕屈肌肱骨头',
  'humeral head of pronator teres': '旋前圆肌肱骨头',
  'iliacus': '髂肌',
  'iliococcygeus': '髂尾肌',
  'iliocostalis cervicis': '颈髂肋肌',
  'iliocostalis lumborum': '腰髂肋肌',
  'iliocostalis thoracis': '胸髂肋肌',
  'iliotibial tract': '髂胫束',
  'inferior head of lateral pterygoid': '翼外肌下头',
  'inferior oblique': '下斜肌',
  'inferior oblique part of longus colli': '颈长肌下斜部',
  'inferior rectus': '下直肌',
  'infraspinatus muscle': '冈下肌',
  'innermost intercostal muscle': '肋间最内肌',
  'intermediate tendon': '中间腱',
  'internal intercostal muscle': '肋间内肌',
  'internal oblique': '腹内斜肌',
  'interosseous membrane of forearm': '前臂骨间膜',
  'interosseous membrane of leg': '小腿骨间膜',
  'interspinalis thoracis': '胸棘间肌',
  'lateral crico-arytenoid': '环杓侧肌',
  'lateral head of flexor hallucis brevis': '拇短屈肌外侧头',
  'lateral head of gastrocnemius': '腓肠肌外侧头',
  'lateral head of triceps brachii': '肱三头肌外侧头',
  'lateral lumbar intertransversarius': '腰横突间外侧肌',
  'lateral rectus': '外直肌',
  'latissimus dorsi': '背阔肌',
  'levator labii superioris': '提上唇肌',
  'levator palpebrae superioris': '上睑提肌',
  'levator scapulae': '肩胛提肌',
  'levator veli palatini': '腭帆提肌',
  'long head of biceps brachii': '肱二头肌长头',
  'long head of biceps femoris': '股二头肌长头',
  'long head of triceps brachii': '肱三头肌长头',
  'long plantar ligament': '足底长韧带',
  'longissimus capitis': '头最长肌',
  'longissimus cervicis': '颈最长肌',
  'longissimus thoracis': '胸最长肌',
  'longus capitis': '头长肌',
  'medial head of flexor hallucis brevis': '拇短屈肌内侧头',
  'medial head of gastrocnemius': '腓肠肌内侧头',
  'medial head of triceps brachii': '肱三头肌内侧头',
  'medial lumbar intertransversarius': '腰横突间内侧肌',
  'medial pterygoid': '翼内肌',
  'medial rectus': '内直肌',
  'median cricothyroid ligament': '环甲正中韧带',
  'mentalis': '颏肌',
  'middle layer of thoracolumbar fascia': '胸腰筋膜中层',
  'multifidus cervicis': '颈多裂肌',
  'multifidus lumborum': '腰多裂肌',
  'multifidus thoracis': '胸多裂肌',
  'mylohyoid': '下颌舌骨肌',
  'nasalis': '鼻肌',
  'oblique arytenoid': '杓斜肌',
  'oblique head of adductor hallucis': '拇收肌斜头',
  'oblique head of adductor pollicis': '拇收肌斜头',
  'obturator externus': '闭孔外肌',
  'obturator internus': '闭孔内肌',
  'omohyoid': '肩胛舌骨肌',
  'opponens digiti minimi of foot': '小趾对趾肌',
  'opponens digiti minimi of hand': '小指对掌肌',
  'opponens pollicis': '拇对掌肌',
  'orbicularis oris': '口轮匝肌',
  'orbital part of orbicularis oculi': '眼轮匝肌眶部',
  'palmaris longus': '掌长肌',
  'palpebral part of orbicularis oculi': '眼轮匝肌睑部',
  'pectineus': '耻骨肌',
  'pectoralis major': '胸大肌',
  'pectoralis minor': '胸小肌',
  'piriformis': '梨状肌',
  'plantaris': '跖肌',
  'platysma': '颈阔肌',
  'popliteus': '腘肌',
  'posterior crico-arytenoid': '环杓后肌',
  'posterior layer of thoracolumbar fascia': '胸腰筋膜后层',
  'procerus': '降眉间肌',
  'pronator quadratus': '旋前方肌',
  'psoas major': '腰大肌',
  'pubococcygeus': '耻尾肌',
  'puborectalis': '耻骨直肠肌',
  'quadratus femoris': '股方肌',
  'quadratus lumborum': '腰方肌',
  'rectus abdominis': '腹直肌',
  'rectus capitis anterior': '头前直肌',
  'rectus capitis lateralis': '头外侧直肌',
  'rectus capitis posterior major': '头后大直肌',
  'rectus capitis posterior minor': '头后小直肌',
  'rectus femoris': '股直肌',
  'rhomboid major': '大菱形肌',
  'rhomboid minor': '小菱形肌',
  'risorius': '笑肌',
  'rotatores': '回旋肌',
  'sartorius': '缝匠肌',
  'scalenus anterior': '前斜角肌',
  'scalenus medius': '中斜角肌',
  'scalenus posterior': '后斜角肌',
  'second lumbrical of foot': '第二蚓状肌（足）',
  'second plantar interosseous of foot': '第二骨间足底肌',
  'semimembranosus': '半膜肌',
  'semispinalis capitis': '头半棘肌',
  'semispinalis cervicis': '颈半棘肌',
  'semispinalis thoracis': '胸半棘肌',
  'semitendinosus': '半腱肌',
  'serratus anterior': '前锯肌',
  'serratus posterior inferior': '下后锯肌',
  'serratus posterior superior': '上后锯肌',
  'set of anterior cervical intertransversarii': '颈横突间前肌群',
  'set of dorsal interossei of hand': '骨间背侧肌（手）',
  'set of interspinales cervicis': '颈棘间肌群',
  'set of interspinales lumborum': '腰棘间肌群',
  'set of levatores costarum breves': '肋提短肌群',
  'set of levatores costarum longi': '肋提长肌群',
  'set of lumbricals of hand': '蚓状肌（手）',
  'set of palmar interossei of hand': '骨间掌侧肌（手）',
  'set of posterior cervical intertransversarii': '颈横突间后肌群',
  'short head of biceps brachii': '肱二头肌短头',
  'short head of biceps femoris': '股二头肌短头',
  'soleus': '比目鱼肌',
  'spinalis': '棘肌',
  'spinalis thoracis': '胸棘肌',
  'splenius capitis': '头夹肌',
  'splenius cervicis': '颈夹肌',
  'sternocleidomastoid': '胸锁乳突肌',
  'sternohyoid': '胸骨舌骨肌',
  'sternothyroid': '胸骨甲状肌',
  'stylohyoid': '茎突舌骨肌',
  'subclavius': '锁骨下肌',
  'subscapularis': '肩胛下肌',
  'superficial head of flexor pollicis brevis': '拇短屈肌浅头',
  'superficial part of masseter': '咬肌浅部',
  'superior head of lateral pterygoid': '翼外肌上头',
  'superior oblique': '上斜肌',
  'superior oblique part of longus colli': '颈长肌上斜部',
  'superior rectus': '上直肌',
  'supinator': '旋后肌',
  'supraspinatus': '冈上肌',
  'temporalis': '颞肌',
  'tendinous arch of levator ani': '肛提肌腱弓',
  'tendon of levator palpebrae superioris': '上睑提肌腱',
  'tensor fasciae latae': '阔筋膜张肌',
  'tensor veli palatini': '腭帆张肌',
  'teres major': '大圆肌',
  'teres minor': '小圆肌',
  'third lumbrical of foot': '第三蚓状肌（足）',
  'third plantar interosseous of foot': '第三骨间足底肌',
  'thyro-arytenoid': '甲杓肌',
  'thyrohyoid': '甲状舌骨肌',
  'tibialis anterior': '胫骨前肌',
  'tibialis posterior': '胫骨后肌',
  'transverse arytenoid': '杓横肌',
  'transverse head of adductor hallucis': '拇收肌横头',
  'transverse head of adductor pollicis': '拇收肌横头',
  'transversus abdominis': '腹横肌',
  'transversus thoracis': '胸横肌',
  'trapezius': '斜方肌',
  'ulnar head of flexor carpi ulnaris': '尺侧腕屈肌尺骨头',
  'ulnar head of pronator teres': '旋前圆肌尺骨头',
  'vastus intermedius': '股中间肌',
  'vastus lateralis': '股外侧肌',
  'vastus medialis': '股内侧肌',
  'vertical intermediate part of longus colli': '颈长肌垂直中间部',
  'zygomaticus major': '颧大肌',
  'zygomaticus minor': '颧小肌',
};

const MODIFIERS: Record<string, string> = {
  'abdominal part': '腹部',
  'clavicular part': '锁骨部',
  'acromial part': '肩峰部',
  'ascending part': '升部',
  'descending part': '降部',
  'transverse part': '横部',
  'sternocostal part': '胸肋部',
  'long head': '长头',
  'short head': '短头',
  'medial head': '内侧头',
  'lateral head': '外侧头',
  'superior head': '上头',
  'inferior head': '下头',
  'oblique head': '斜头',
  'transverse head': '横头',
  'superficial head': '浅头',
  'humeral head': '肱骨头',
  'ulnar head': '尺骨头',
  'deep part': '深部',
  'superficial part': '浅部',
  'orbital part': '眶部',
  'palpebral part': '睑部',
  'anterior layer': '前层',
  'middle layer': '中层',
  'posterior layer': '后层',
};

const BONE_BASE: Record<string, string> = {
  'atlas': '寰椎',
  'axis': '枢椎',
  'body of sternum': '胸骨体',
  'manubrium': '胸骨柄',
  'xiphoid process': '剑突',
  'ethmoid': '筛骨',
  'frontal bone': '额骨',
  'hyoid bone': '舌骨',
  'occipital bone': '枕骨',
  'sphenoid bone': '蝶骨',
  'vomer': '犁骨',
  'mandible': '下颌骨',
  'calcaneus': '跟骨',
  'capitate': '头状骨',
  'clavicle': '锁骨',
  'cuboid bone': '骰骨',
  'femur': '股骨',
  'fibula': '腓骨',
  'hamate': '钩骨',
  'hip bone': '髋骨',
  'humerus': '肱骨',
  'intermediate cuneiform bone': '中间楔骨',
  'lacrimal bone': '泪骨',
  'lateral cuneiform bone': '外侧楔骨',
  'lunate': '月骨',
  'maxilla': '上颌骨',
  'medial cuneiform bone': '内侧楔骨',
  'nasal bone': '鼻骨',
  'palatine bone': '腭骨',
  'parietal bone': '顶骨',
  'patella': '髌骨',
  'pisiform': '豌豆骨',
  'radius': '桡骨',
  'scaphoid': '手舟骨',
  'scapula': '肩胛骨',
  'talus': '距骨',
  'temporal bone': '颞骨',
  'tibia': '胫骨',
  'trapezium': '大多角骨',
  'trapezoid': '小多角骨',
  'ulna': '尺骨',
  'zygomatic bone': '颧骨',
  'navicular bone of foot': '足舟骨',
  'sesamoid bone of foot': '足籽骨',
};

const ORDINALS: Record<string, string> = {
  first: '一', second: '二', third: '三', fourth: '四', fifth: '五',
  sixth: '六', seventh: '七', eighth: '八', ninth: '九', tenth: '十',
  eleventh: '十一', twelfth: '十二',
};

const DIGITS: Record<string, string> = {
  'thumb': '拇指', 'index finger': '示指', 'middle finger': '中指',
  'ring finger': '环指', 'little finger': '小指',
  'big toe': '拇趾', 'second toe': '第二趾', 'third toe': '第三趾',
  'fourth toe': '第四趾', 'little toe': '小趾',
};

function stripSuffix(name: string): string {
  return name.replace(/\s*\(\d+\)\s*$/, '').trim();
}

function sidePrefix(name: string): { side: string; rest: string } {
  const m = name.match(/^(left|right)\s+(.*)$/);
  if (m) return { side: m[1] === 'left' ? '左' : '右', rest: m[2] };
  const m2 = name.match(/^(.*?)\s+of\s+(left|right)\s+(.*)$/);
  if (m2) return { side: m2[2] === 'left' ? '左' : '右', rest: `${m2[1]} of ${m2[3]}` };
  return { side: '', rest: name };
}

function translateBone(raw: string): string | null {
  const name = stripSuffix(raw);
  const { side, rest } = sidePrefix(name);

  const ph = rest.match(/^(distal|middle|proximal) phalanx of (.+)$/);
  if (ph) {
    const seg = ph[1] === 'distal' ? '远节' : ph[1] === 'middle' ? '中节' : '近节';
    const digit = DIGITS[ph[2]];
    if (digit) {
      const kind = ph[2].includes('toe') || ph[2] === 'big toe' ? '趾骨' : '指骨';
      return `${side}${digit}${seg}${kind}`;
    }
  }

  const vert = rest.match(/^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) (cervical|thoracic|lumbar) vertebra$/);
  if (vert) {
    const region = vert[2] === 'cervical' ? '颈椎' : vert[2] === 'thoracic' ? '胸椎' : '腰椎';
    return `第${ORDINALS[vert[1]]}${region}`;
  }

  const rib = rest.match(/^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) rib$/);
  if (rib) return `${side}第${ORDINALS[rib[1]]}肋`;

  const meta = rest.match(/^(first|second|third|fourth|fifth) (metacarpal|metatarsal) bone$/);
  if (meta) return `${side}第${ORDINALS[meta[1]]}${meta[2] === 'metacarpal' ? '掌骨' : '跖骨'}`;

  const base = BONE_BASE[rest];
  if (base) return `${side}${base}`;
  return null;
}

function translateMuscle(raw: string): string | null {
  const name = stripSuffix(raw);
  const { side, rest } = sidePrefix(name);

  const mod = rest.match(/^(.*?) (part|head|layer) of (.+)$/);
  if (mod) {
    const key = `${mod[1]} ${mod[2]}`;
    const baseZh = MUSCLE_BASE[mod[3]];
    const modZh = MODIFIERS[key];
    if (baseZh) return `${side}${baseZh}${modZh ?? `（${key}）`}`;
  }

  const base = MUSCLE_BASE[rest];
  if (base) return `${side}${base}`;
  return null;
}

export interface AnatomyName {
  zh: string;
  en: string;
  kind: 'muscle' | 'bone' | 'nerve' | 'vessel' | 'organ' | 'lymph';
}

/** 英文名 → 中文解剖学名词；未收录时回退英文 */
export function translateAnatomy(rawName: string, kind: 'muscle' | 'bone' | 'nerve' | 'vessel' | 'organ' | 'lymph'): AnatomyName {
  const en = stripSuffix(rawName);
  if (kind === 'nerve' || kind === 'vessel') {
    return translateNV(rawName, kind);
  }
  if (kind === 'organ') {
    return translateOrgan(rawName);
  }
  if (kind === 'lymph') {
    return translateLymph(rawName);
  }
  const zh = (kind === 'bone' ? translateBone(rawName) : translateMuscle(rawName)) ?? en;
  return { zh, en, kind };
}

// ---------------------------------------------------------------- 神经 / 血管（Z-Anatomy 命名）

const NV_BASE: Record<string, string> = {
  // 脑与脊髓
  'cerebrum': '大脑', 'cerebellum': '小脑', 'brainstem': '脑干', 'midbrain': '中脑',
  'pons': '脑桥', 'medulla oblongata': '延髓', 'spinal cord': '脊髓',
  'thalamus': '丘脑', 'hypothalamus': '下丘脑', 'hippocampus': '海马',
  'amygdala': '杏仁体', 'corpus callosum': '胼胝体', 'fornix': '穹窿',
  'pineal gland': '松果体', 'pituitary gland': '垂体', 'optic chiasm': '视交叉',
  'caudate nucleus': '尾状核', 'putamen': '壳', 'globus pallidus': '苍白球',
  'substantia nigra': '黑质', 'red nucleus': '红核', 'cerebral aqueduct': '中脑水管',
  'fourth ventricle': '第四脑室', 'third ventricle': '第三脑室', 'lateral ventricle': '侧脑室',
  'superior colliculus': '上丘', 'inferior colliculus': '下丘',
  'medullary pyramid': '延髓锥体', 'medullary olive': '延髓橄榄',
  'olfactory bulb': '嗅球', 'olfactory tract': '嗅束', 'optic nerve': '视神经',
  'optic tract': '视束', 'retina': '视网膜', 'cochlea': '耳蜗',
  // 周围神经主干
  'abducens nerve': '展神经', 'accessory nerve': '副神经', 'facial nerve': '面神经',
  'glossopharyngeal nerve': '舌咽神经', 'hypoglossal nerve': '舌下神经',
  'oculomotor nerve': '动眼神经', 'trochlear nerve': '滑车神经',
  'trigeminal nerve': '三叉神经', 'vagus nerve': '迷走神经',
  'vestibulocochlear nerve': '前庭蜗神经', 'olfactory nerve': '嗅神经',
  'median nerve': '正中神经', 'ulnar nerve': '尺神经', 'radial nerve': '桡神经',
  'musculocutaneous nerve': '肌皮神经', 'axillary nerve': '腋神经',
  'sciatic nerve': '坐骨神经', 'tibial nerve': '胫神经',
  'common fibular nerve': '腓总神经', 'common peroneal nerve': '腓总神经',
  'superficial fibular nerve': '腓浅神经', 'deep fibular nerve': '腓深神经',
  'femoral nerve': '股神经', 'obturator nerve': '闭孔神经',
  'pudendal nerve': '阴部神经', 'phrenic nerve': '膈神经',
  'brachial plexus': '臂丛', 'lumbar plexus': '腰丛', 'sacral plexus': '骶丛',
  'cervical plexus': '颈丛', 'intercostal nerve': '肋间神经',
  'lateral femoral cutaneous nerve': '股外侧皮神经',
  'posterior femoral cutaneous nerve': '股后皮神经',
  'sural nerve': '腓肠神经', 'saphenous nerve': '隐神经',
  'medial plantar nerve': '足底内侧神经', 'lateral plantar nerve': '足底外侧神经',
  'digital nerve': '指神经', 'palmar digital nerve': '指掌侧神经',
  // 心与血管主干
  'heart': '心', 'left atrium': '左心房', 'right atrium': '右心房',
  'left ventricle': '左心室', 'right ventricle': '右心室',
  'aorta': '主动脉', 'ascending aorta': '升主动脉', 'descending aorta': '降主动脉',
  'aortic arch': '主动脉弓', 'thoracic aorta': '胸主动脉', 'abdominal aorta': '腹主动脉',
  'pulmonary trunk': '肺动脉干', 'pulmonary artery': '肺动脉', 'pulmonary vein': '肺静脉',
  'superior vena cava': '上腔静脉', 'inferior vena cava': '下腔静脉',
  'common carotid artery': '颈总动脉', 'internal carotid artery': '颈内动脉',
  'external carotid artery': '颈外动脉', 'vertebral artery': '椎动脉',
  'subclavian artery': '锁骨下动脉', 'subclavian vein': '锁骨下静脉',
  'axillary artery': '腋动脉', 'axillary vein': '腋静脉',
  'brachial artery': '肱动脉', 'brachial vein': '肱静脉',
  'radial artery': '桡动脉', 'radial vein': '桡静脉',
  'ulnar artery': '尺动脉', 'ulnar vein': '尺静脉',
  'common iliac artery': '髂总动脉', 'internal iliac artery': '髂内动脉',
  'external iliac artery': '髂外动脉', 'common iliac vein': '髂总静脉',
  'femoral artery': '股动脉', 'femoral vein': '股静脉',
  'popliteal artery': '腘动脉', 'popliteal vein': '腘静脉',
  'anterior tibial artery': '胫前动脉', 'posterior tibial artery': '胫后动脉',
  'fibular artery': '腓动脉', 'peroneal artery': '腓动脉',
  'dorsalis pedis artery': '足背动脉', 'great saphenous vein': '大隐静脉',
  'small saphenous vein': '小隐静脉', 'internal jugular vein': '颈内静脉',
  'external jugular vein': '颈外静脉', 'brachiocephalic vein': '头臂静脉',
  'renal artery': '肾动脉', 'renal vein': '肾静脉',
  'celiac trunk': '腹腔干', 'superior mesenteric artery': '肠系膜上动脉',
  'inferior mesenteric artery': '肠系膜下动脉', 'hepatic portal vein': '肝门静脉',
  'splenic artery': '脾动脉', 'left gastric artery': '胃左动脉',
  'coronary artery': '冠状动脉', 'left coronary artery': '左冠状动脉',
  'right coronary artery': '右冠状动脉', 'coronary sinus': '冠状窦',
  'mitral valve': '二尖瓣', 'tricuspid valve': '三尖瓣',
  'aortic valve': '主动脉瓣', 'pulmonary valve': '肺动脉瓣',
  'interventricular septum': '室间隔', 'interatrial septum': '房间隔',
  'chordae tendineae': '腱索', 'papillary muscle': '乳头肌',
};

/** 子串匹配兜底：长词优先，覆盖分支/段级命名 */
const NV_KEYWORDS: Array<[string, string]> = ([
  ['common fibular nerve', '腓总神经'], ['deep fibular nerve', '腓深神经'], ['superficial fibular nerve', '腓浅神经'],
  ['fibular nerve', '腓神经'], ['sciatic nerve', '坐骨神经'], ['tibial nerve', '胫神经'],
  ['median nerve', '正中神经'], ['ulnar nerve', '尺神经'], ['radial nerve', '桡神经'],
  ['musculocutaneous nerve', '肌皮神经'], ['axillary nerve', '腋神经'], ['femoral nerve', '股神经'],
  ['obturator nerve', '闭孔神经'], ['vagus nerve', '迷走神经'], ['phrenic nerve', '膈神经'],
  ['brachial plexus', '臂丛'], ['lumbar plexus', '腰丛'], ['sacral plexus', '骶丛'], ['coccygeal plexus', '尾丛'],
  ['spinal cord', '脊髓'], ['spinal nerve', '脊神经'], ['cauda equina', '马尾'], ['dorsal root', '背根'], ['ventral root', '前根'],
  ['optic nerve', '视神经'], ['oculomotor nerve', '动眼神经'], ['trochlear nerve', '滑车神经'],
  ['trigeminal nerve', '三叉神经'], ['abducens nerve', '展神经'], ['facial nerve', '面神经'],
  ['vestibulocochlear nerve', '前庭蜗神经'], ['glossopharyngeal nerve', '舌咽神经'],
  ['accessory nerve', '副神经'], ['hypoglossal nerve', '舌下神经'], ['olfactory', '嗅'],
  ['intercostal nerve', '肋间神经'], ['iliohypogastric', '髂腹下神经'], ['ilioinguinal', '髂腹股沟神经'],
  ['genitofemoral', '生殖股神经'], ['lateral femoral cutaneous', '股外侧皮神经'], ['posterior femoral cutaneous', '股后皮神经'],
  ['pudendal', '阴部神经'], ['sural nerve', '腓肠神经'], ['saphenous nerve', '隐神经'],
  ['sympathetic trunk', '交感干'], ['sympathetic', '交感神经'], ['ganglion', '神经节'],
  ['cerebrum', '大脑'], ['cerebellum', '小脑'], ['brainstem', '脑干'], ['medulla oblongata', '延髓'],
  ['pons', '脑桥'], ['midbrain', '中脑'], ['thalamus', '丘脑'], ['hypothalamus', '下丘脑'],
  ['hippocampus', '海马'], ['amygdala', '杏仁体'], ['dura', '硬膜'], ['arachnoid', '蛛网膜'], ['pia', '软膜'],
  ['superior vena cava', '上腔静脉'], ['inferior vena cava', '下腔静脉'], ['vena cava', '腔静脉'],
  ['pulmonary vein', '肺静脉'], ['pulmonary trunk', '肺动脉干'], ['pulmonary artery', '肺动脉'],
  ['ascending aorta', '升主动脉'], ['aortic arch', '主动脉弓'], ['descending aorta', '降主动脉'],
  ['thoracic aorta', '胸主动脉'], ['abdominal aorta', '腹主动脉'], ['aorta', '主动脉'],
  ['common carotid', '颈总动脉'], ['internal carotid', '颈内动脉'], ['external carotid', '颈外动脉'],
  ['carotid', '颈动脉'], ['vertebral artery', '椎动脉'], ['basilar artery', '基底动脉'],
  ['subclavian artery', '锁骨下动脉'], ['subclavian vein', '锁骨下静脉'], ['subclavian', '锁骨下'],
  ['axillary artery', '腋动脉'], ['axillary vein', '腋静脉'], ['brachial artery', '肱动脉'], ['brachial vein', '肱静脉'],
  ['radial artery', '桡动脉'], ['ulnar artery', '尺动脉'], ['cephalic vein', '头静脉'], ['basilic vein', '贵要静脉'],
  ['median cubital', '肘正中静脉'], ['internal jugular', '颈内静脉'], ['external jugular', '颈外静脉'],
  ['jugular', '颈静脉'], ['brachiocephalic', '头臂'], ['azygos', '奇静脉'],
  ['common iliac', '髂总'], ['internal iliac', '髂内'], ['external iliac', '髂外'], ['iliac', '髂'],
  ['femoral artery', '股动脉'], ['femoral vein', '股静脉'], ['popliteal artery', '腘动脉'], ['popliteal vein', '腘静脉'],
  ['anterior tibial artery', '胫前动脉'], ['posterior tibial artery', '胫后动脉'], ['tibial artery', '胫动脉'],
  ['tibial vein', '胫静脉'], ['fibular artery', '腓动脉'], ['dorsalis pedis', '足背动脉'],
  ['great saphenous', '大隐静脉'], ['small saphenous', '小隐静脉'], ['saphenous', '隐静脉'],
  ['celiac trunk', '腹腔干'], ['superior mesenteric', '肠系膜上'], ['inferior mesenteric', '肠系膜下'],
  ['renal artery', '肾动脉'], ['renal vein', '肾静脉'], ['hepatic artery', '肝动脉'], ['hepatic vein', '肝静脉'],
  ['portal vein', '门静脉'], ['splenic artery', '脾动脉'], ['splenic vein', '脾静脉'],
  ['left gastric', '胃左'], ['coronary artery', '冠状动脉'], ['coronary', '冠状'],
  ['cerebral artery', '大脑动脉'], ['cerebellar artery', '小脑动脉'],
  ['left atrium', '左心房'], ['right atrium', '右心房'], ['left ventricle', '左心室'], ['right ventricle', '右心室'],
  ['atrioventricular valve', '房室瓣'], ['semilunar', '半月瓣'], ['papillary muscle', '乳头肌'],
  ['chordae tendineae', '腱索'], ['septum', '间隔'], ['valve', '瓣膜'], ['atrium', '心房'], ['ventricle', '心室'],
] as Array<[string, string]>).sort((a, b) => b[0].length - a[0].length);

function translateNV(raw: string, kind: 'nerve' | 'vessel'): AnatomyName {
  const display = raw.includes('__') ? raw.split('__').slice(1).join('__') : raw;
  let en = display.trim();
  let side = '';
  if (en.endsWith('.l')) { side = '左'; en = en.slice(0, -2); }
  else if (en.endsWith('.r')) { side = '右'; en = en.slice(0, -2); }
  const lead = en.match(/^(Left|Right)\s+(.*)$/);
  if (lead) { side = lead[1] === 'Left' ? '左' : '右'; en = lead[2]; }
  en = en.trim();
  const lower = en.toLowerCase();
  const base = NV_BASE[lower];
  let zh = base ? `${side}${base}` : '';
  if (!zh) {
    const kw = NV_KEYWORDS.find(([k]) => lower.includes(k));
    if (kw) zh = `${side}${kw[1]}`;
  }
  if (!zh) zh = `${side}${en}`;
  return { zh, en, kind };
}

// ---------------------------------------------------------------- 器官（Z-Anatomy organ 命名，v4.3）

const ORG_BASE: Record<string, string> = {
  'liver': '肝', 'stomach': '胃', 'duodenum': '十二指肠', 'jejunum': '空肠', 'ileum': '回肠',
  'pancreas': '胰', 'gallbladder': '胆囊', 'spleen': '脾', 'kidney': '肾', 'urinary bladder': '膀胱',
  'bladder': '膀胱', 'trachea': '气管', 'larynx': '喉', 'epiglottis': '会厌', 'tongue': '舌',
  'pharynx': '咽', 'oesophagus': '食管', 'esophagus': '食管', 'uterus': '子宫', 'ovary': '卵巢',
  'prostate': '前列腺', 'testis': '睾丸', 'thyroid gland': '甲状腺', 'parathyroid gland': '甲状旁腺',
  'suprarenal gland': '肾上腺', 'adrenal gland': '肾上腺', 'hypophysis': '垂体', 'pineal gland': '松果体',
  'thymus': '胸腺', 'tonsil': '扁桃体', 'parotid gland': '腮腺', 'submandibular gland': '下颌下腺',
  'sublingual gland': '舌下腺', 'ureter': '输尿管', 'rectum': '直肠', 'vermiform appendix': '阑尾',
  'lung': '肺', 'heart': '心', 'peritoneum': '腹膜', 'gingiva': '牙龈', 'uvula of palate': '悬雍垂',
  'palate': '腭', 'mouth': '口腔', 'fauces': '咽峡', 'nose': '鼻', 'bile duct': '胆管',
  'pancreatic duct': '胰管', 'accessory pancreatic duct': '副胰管', 'sigmoid colon': '乙状结肠',
  'ascending colon': '升结肠', 'descending colon': '降结肠', 'transverse colon': '横结肠',
  'small intestine': '小肠', 'large intestine': '大肠', 'colon': '结肠', 'mucosa of stomach': '胃黏膜',
};

/** 子串兜底：长词优先（肝段/支气管树/结肠带等段级命名） */
const ORG_KEYWORDS: Array<[string, string]> = ([
  ['segmental bronchus', '段支气管'], ['lobar bronchus', '叶支气管'], ['main bronchus', '主支气管'],
  ['bronchus', '支气管'], ['bronchi', '支气管'],
  ['segment of liver', '肝段'], ['liver', '肝'],
  ['ascending colon', '升结肠'], ['descending colon', '降结肠'], ['transverse colon', '横结肠'],
  ['sigmoid colon', '乙状结肠'], ['colon', '结肠'], ['small intestine', '小肠'], ['large intestine', '大肠'],
  ['vermiform appendix', '阑尾'], ['appendix', '阑尾'],
  ['bile duct', '胆管'], ['pancreatic duct', '胰管'], ['pancreas', '胰'],
  ['parotid', '腮腺'], ['submandibular', '下颌下腺'], ['sublingual', '舌下腺'], ['salivary', '唾液腺'],
  ['paranasal', '鼻旁窦'], ['peritoneal', '腹膜'], ['peritoneum', '腹膜'], ['omentum', '网膜'],
  ['mesocol', '结肠系膜'], ['taenia', '结肠带'], ['uvula', '悬雍垂'], ['palate', '腭'],
  ['gingiva', '牙龈'], ['fauces', '咽峡'], ['pharynx', '咽'], ['oesophagus', '食管'], ['esophagus', '食管'],
  ['epiglottis', '会厌'], ['larynx', '喉'], ['trachea', '气管'], ['tongue', '舌'],
  ['thyroid', '甲状腺'], ['parathyroid', '甲状旁腺'], ['suprarenal', '肾上腺'], ['adrenal', '肾上腺'],
  ['hypophysis', '垂体'], ['pituitary', '垂体'], ['pineal', '松果体'], ['thymus', '胸腺'],
  ['endocrine', '内分泌腺'], ['visceral fascia', '内脏筋膜'], ['digestive canal', '消化管'],
  ['urinary bladder', '膀胱'], ['bladder', '膀胱'], ['ureter', '输尿管'], ['rectum', '直肠'],
  ['uterus', '子宫'], ['ovary', '卵巢'], ['prostate', '前列腺'], ['testis', '睾丸'],
  ['kidney', '肾'], ['renal', '肾'], ['spleen', '脾'], ['stomach', '胃'], ['duodenum', '十二指肠'],
  ['jejunum', '空肠'], ['ileum', '回肠'], ['lung', '肺'],
] as Array<[string, string]>).sort((a, b) => b[0].length - a[0].length);

function translateOrgan(raw: string): AnatomyName {
  let en = raw.replace(/\.j$/, '').trim();
  let side = '';
  if (en.endsWith('.l')) { side = '左'; en = en.slice(0, -2); }
  else if (en.endsWith('.r')) { side = '右'; en = en.slice(0, -2); }
  const lead = en.match(/^\(?(Left|Right)\s+(.*)$/);
  if (lead) { side = lead[1] === 'Left' ? '左' : '右'; en = lead[2]; }
  en = en.replace(/\)$/, '').trim();
  const lower = en.toLowerCase();
  const base = ORG_BASE[lower];
  let zh = base ? `${side}${base}` : '';
  if (!zh) {
    const kw = ORG_KEYWORDS.find(([k]) => lower.includes(k));
    if (kw) zh = `${side}${kw[1]}`;
  }
  if (!zh) zh = `${side}${en}`;
  return { zh, en, kind: 'organ' };
}

// ---------------------------------------------------------------- 淋巴（Z-Anatomy lymphatic 命名，v4.4）

/** 长词优先：淋巴结群按区域译名 + 扁桃体/咽淋巴环 */
const LYMPH_KEYWORDS: Array<[string, string]> = ([
  ['superolateral superficial inguinal', '腹股沟浅上外侧'], ['superomedial superficial inguinal', '腹股沟浅上内侧'],
  ['inferior superficial inguinal', '腹股沟浅下'], ['superficial inguinal', '腹股沟浅'],
  ['proximal deep inguinal', '腹股沟深近侧'], ['intermediate deep inguinal', '腹股沟深中间'],
  ['deep inguinal', '腹股沟深'], ['inguinal', '腹股沟'],
  ['superficial popliteal', '腘浅'], ['deep popliteal', '腘深'], ['popliteal', '腘'],
  ['anterior tibial', '胫前'], ['posterior tibial', '胫后'], ['fibular', '腓'],
  ['jugulodigastric', '颈静脉二腹肌'], ['lateral superior jugular', '颈静脉上外侧'],
  ['anterior inferior jugular', '颈静脉下前'], ['superior deep lateral cervical', '颈外侧深上'],
  ['inferior deep lateral cervical', '颈外侧深下'], ['superficial lateral cervical', '颈外侧浅'],
  ['superficial anterior cervical', '颈前浅'], ['deep anterior cervical', '颈前深'],
  ['anterior cervical', '颈前'], ['lateral cervical', '颈外侧'], ['retropharyngeal', '咽后'],
  ['pretracheal', '气管前'], ['paratracheal cervical', '颈部气管旁'], ['paratracheal thoracic', '胸部气管旁'],
  ['paratracheal', '气管旁'], ['supraclavicular', '锁骨上'], ['infraclavicular', '锁骨下'],
  ['supratrochlear', '滑车上'], ['cubital', '肘'], ['apical axillary', '腋尖'],
  ['central axillary', '腋中央'], ['lateral axillary', '腋外侧'], ['anterior axillary', '腋前'],
  ['posterior axillary', '腋后'], ['interpectoral', '胸肌间'], ['brachial', '臂'],
  ['axillary', '腋'], ['parasternal', '胸骨旁'], ['intercostal', '肋间'],
  ['superior tracheobronchial', '气管支气管上'], ['inferior tracheobronchial', '气管支气管下'],
  ['tracheobronchial', '气管支气管'], ['pulmonary', '肺'], ['intrapulmonary', '肺内'],
  ['bronchopulmonary', '支气管肺'], ['mediastinal', '纵隔'], ['prepericardial', '心包前'],
  ['lateral pericardial', '心包外侧'], ['juxta-oesophageal', '食管旁'], ['brachiocephalic', '头臂'],
  ['ligamentum arteriosum', '动脉韧带'], ['azygos', '奇静脉'], ['prevertebral', '椎前'],
  ['superior diaphragmatic', '膈上'], ['inferior diaphragmatic', '膈下'], ['diaphragmatic', '膈'],
  ['coeliac', '腹腔'], ['gastric', '胃'], ['gastro-omental', '胃网膜'], ['pyloric', '幽门'],
  ['suprapyloric', '幽门上'], ['subpyloric', '幽门下'], ['retropyloric', '幽门后'],
  ['pancreaticoduodenal', '胰十二指肠'], ['pancreatic', '胰'], ['splenic', '脾'],
  ['cystic', '胆囊'], ['hepatic', '肝'], ['superior mesenteric', '肠系膜上'],
  ['inferior mesenteric', '肠系膜下'], ['mesenteric', '肠系膜'], ['juxta-intestinal', '肠旁'],
  ['middle colic', '中结肠'], ['right colic', '右结肠'], ['left colic', '左结肠'],
  ['paracolic', '结肠旁'], ['ileocolic', '回结肠'], ['appendicular', '阑尾'],
  ['precaecal', '盲肠前'], ['retrocaecal', '盲肠后'], ['sigmoid', '乙状结肠'],
  ['precaval', '腔静脉前'], ['lateral caval', '腔静脉外侧'], ['retrocaval', '腔静脉后'],
  ['pre-aortic', '主动脉前'], ['lateral aortic', '主动脉外侧'], ['retro-aortic', '主动脉后'],
  ['intermediate lumbar', '腰中间'], ['lumbar', '腰'], ['subaortic', '主动脉下'],
  ['common iliac', '髂总'], ['external iliac', '髂外'], ['internal iliac', '髂内'],
  ['iliac', '髂'], ['median sacral', '骶正中'], ['lateral sacral', '骶外侧'], ['sacral', '骶'],
  ['obturator', '闭孔'], ['inferior gluteal', '臀下'], ['superior gluteal', '臀上'], ['gluteal', '臀'],
  ['paravesical', '膀胱旁'], ['prevesical', '膀胱前'], ['postvesical', '膀胱后'],
  ['lateral vesical', '膀胱外侧'], ['vesical', '膀胱'], ['pararectal', '直肠旁'],
  ['inferior epigastric', '腹壁下'], ['epigastric', '腹壁上'],
  ['medial lacunar', '腔隙内侧'], ['intermediate lacunar', '腔隙中间'], ['lateral lacunar', '腔隙外侧'],
  ['deep parotid', '腮腺深'], ['superficial parotid', '腮腺浅'], ['intraglandular parotid', '腮腺腺内'],
  ['parotid', '腮腺'], ['submandibular', '下颌下'], ['submental', '颏下'], ['mandibular', '下颌'],
  ['bucinator', '颊'], ['nasolabial', '鼻唇'], ['occipital', '枕'], ['mastoid', '乳突'],
  ['pre-auricular', '耳前'], ['infra-auricular', '耳下'], ['facial', '面'],
  ['thyroid', '甲状腺'], ['palatine tonsil', '腭扁桃体'], ['pharyngeal lymphoid ring', '咽淋巴环'],
  ['tonsil', '扁桃体'], ['thoracic lymph node', '胸部淋巴结'], ['parietal thoracic', '胸壁'],
  ['parietal abdominal', '腹壁'], ['visceral abdominal', '腹腔脏器'], ['parietal pelvic', '盆壁'],
  ['visceral pelvic', '盆腔脏器'], ['pelvic', '盆腔'], ['abdominal', '腹腔'],
  ['lymph nodes of head', '头部淋巴结'], ['lymph nodes of neck', '颈部淋巴结'],
  ['lymph nodes of upper limb', '上肢淋巴结'], ['lymph nodes of lower limb', '下肢淋巴结'],
] as Array<[string, string]>).sort((a, b) => b[0].length - a[0].length);

function translateLymph(raw: string): AnatomyName {
  let en = raw.replace(/\.j$/, '').trim();
  let side = '';
  if (en.endsWith('.l')) { side = '左'; en = en.slice(0, -2); }
  else if (en.endsWith('.r')) { side = '右'; en = en.slice(0, -2); }
  const lead = en.match(/^\(?(Left|Right)\s+(.*)$/);
  if (lead) { side = lead[1] === 'Left' ? '左' : '右'; en = lead[2]; }
  en = en.replace(/\)$/, '').trim();
  const lower = en.toLowerCase();
  const kw = LYMPH_KEYWORDS.find(([k]) => lower.includes(k));
  let zh: string;
  if (kw) {
    const isNode = /node|nodes/.test(lower);
    zh = `${side}${kw[1]}${isNode ? '淋巴结' : ''}`;
  } else {
    zh = `${side}${en}`;
  }
  return { zh, en, kind: 'lymph' };
}
