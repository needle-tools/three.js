const samplers = new WeakMap();

/** Select the HTML texture sample that owns pointer input for a custom node graph. */
function setHTMLTextureInteraction( material, sampler ) {

	if ( sampler === null ) {

		samplers.delete( material );
		return;

	}
	if ( ! material.isNodeMaterial || ! sampler?.isTextureNode || ! sampler.value?.isHTMLTexture ) {

		throw new TypeError( 'Expected a node material and an HTML texture sampling node.' );

	}
	samplers.set( material, sampler );

}

function getHTMLTextureSampler( material ) {

	return samplers.get( material );

}

function getInteractionTexture( material ) {

	return samplers.get( material )?.value ?? material?.map;

}

export { getHTMLTextureSampler, getInteractionTexture, setHTMLTextureInteraction };
