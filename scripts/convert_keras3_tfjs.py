#!/usr/bin/env python3
# Usage: python scripts/convert_keras3_tfjs.py <keras3 model.json> <output model.json>
# Convert a Keras-3 TF.js layers-model topology into a Keras-2 style Sequential topology TF.js can parse.
import json, sys
src, dst = sys.argv[1], sys.argv[2]
m = json.load(open(src))
layers = m['modelTopology']['model_config']['config']['layers']

def clean(v):
    if isinstance(v, dict):
        if v.get('class_name') == 'DTypePolicy':
            return v['config']['name']
        if 'class_name' in v and 'config' in v:
            return {'class_name': v['class_name'], 'config': clean(v['config'])}
        return {k: clean(x) for k, x in v.items() if k not in ('module', 'registered_name')}
    if isinstance(v, list):
        return [clean(x) for x in v]
    return v

inp = layers[0]
assert inp['class_name'] == 'InputLayer'
batch_shape = inp['config']['batch_shape']
out = []
for i, l in enumerate(layers[1:]):
    cfg = clean(l['config'])
    cfg.pop('seed', None)
    cfg.pop('quantization_config', None)
    cfg.pop('lora_rank', None)
    if i == 0:
        cfg['batch_input_shape'] = batch_shape
    out.append({'class_name': l['class_name'], 'config': cfg})

m['modelTopology'] = {
    'class_name': 'Sequential',
    'config': {'name': 'maintenx_lstm', 'layers': out},
    'keras_version': '2.15.0',
    'backend': 'tensorflow',
}
m.pop('signature', None)
json.dump(m, open(dst, 'w'))
print('layers:', [(l['class_name'], l['config']['name']) for l in out])
