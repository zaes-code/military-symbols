import {externalRendererFor, registerExternalRenderer} from '@zaes/military-symbols';

describe('the external-renderer router', () => {
    it('routes only what a registered renderer accepts, and unregisters', () => {
        const metoc = {
            name: 'metoc',
            accepts: (s: {kind: string; symbolSet?: string}) => s.kind === 'numeric' && (s.symbolSet === '45' || s.symbolSet === '46'),
            render: () => 'drawn',
        };
        const off = registerExternalRenderer(metoc);
        expect(externalRendererFor('150345000011010000000000000000')?.name).toBe('metoc');
        expect(externalRendererFor('150310000012110000000000000000')).toBeUndefined();
        off();
        expect(externalRendererFor('150345000011010000000000000000')).toBeUndefined();
    });

    it('ignores a code it cannot read', () => {
        expect(externalRendererFor('nonsense')).toBeUndefined();
    });
});
