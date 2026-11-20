// The symbol picker, alone on a page.
import {createSymbolPicker} from '@zaes/military-symbols/picker';

const picked = document.getElementById('picked')!;
const picker = createSymbolPicker(document.getElementById('picker')!, {
    onPick: (sidc, entity) => {
        picked.textContent = `${sidc}  ${entity.path.join(' › ')}`;
    },
});
(window as unknown as {example: unknown}).example = {picker};
