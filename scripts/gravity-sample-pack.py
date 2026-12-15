from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import sys
root=Path(sys.argv[1])/'assets'
out=root/'samples/gravity-sample-pack.zip'
pages=sorted((root/'images/book-previews/gravity-sop-library-volume-1').glob('page-*.webp'))
assert len(pages)==4
with ZipFile(out,'w',ZIP_DEFLATED) as z:
 for p in pages:z.write(p,'01 SOP Library Volume 1/'+p.name)
 z.write(root/'system-previews/food-cost-inventory-manual.pdf','02 Food Cost and Inventory preview.pdf')
 z.write(root/'downloads/gravity-field-sheet-01-manager-excuses.pdf','03 Manager follow-through Field Sheet.pdf')
with ZipFile(out) as z:assert not z.testzip() and len(z.namelist())==6
