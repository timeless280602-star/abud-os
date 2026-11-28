import sys,shutil
from pathlib import Path
import openwakeword
from openwakeword.utils import download_models
# Feature models remain at the library default location used by Model().
download_models(model_names=['hey_jarvis'])
source=Path(openwakeword.__file__).parent/'resources'/'models'/'hey_jarvis_v0.1.onnx'
if not source.is_file():raise RuntimeError('Model Hey Jarvis tidak ditemukan setelah unduhan.')
dest=Path(sys.argv[1]);dest.mkdir(parents=True,exist_ok=True)
shutil.copy2(source,dest/source.name)
print('Model Hey Jarvis siap. Hey ABUD memerlukan model kustom.')
