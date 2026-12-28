// The line between two browsers in the same room. They first talk over the server (worker.mjs), so everything works from the first moment. Meanwhile they look
// for a straight way (WebRTC). When it opens, everything goes from browser to browser; when it breaks, the server is still there. Two tabs of one browser need no network.
//
//   const link = new Link( 'KTRW7', { url: '/api/race' } );
//   link.onjoin = () => …   link.onleave = …   link.onfast = ( numbers ) => …   link.onsure = ( object ) => …   link.onstate = ( state ) => …
//   link.fast( Float32Array )   many times a second, may get lost        link.sure( object )   arrives once and in order
//
// The method follows src/net/link.ts of RallyBench, https://github.com/matthewthedude/rallybench
// Copyright (c) 2026 @matthewabides, MIT licence, see LICENSE-rallybench.txt.

const ICE = [ { urls: 'stun:stun.cloudflare.com:3478' } ], LONG = 130000, ROW = 4096, JAM = 48e3, PATIENCE = 8000, LETTERS = 'ACDEFGHJKLMNPQRTUVWXY34679';
const some = ( n = 8 ) => [ ...crypto.getRandomValues( new Uint8Array( n ) ) ].map( ( b ) => b.toString( 16 ).padStart( 2, '0' ) ).join( '' ), read = ( s ) => { try { const o = JSON.parse( s ); return o && typeof o === 'object' ? o : null; } catch { return null; } };
/** A code that can be read out: no letters that look or sound like others. */
export const roomCode = ( n = 5 ) => [ ...crypto.getRandomValues( new Uint32Array( n ) ) ].map( ( x ) => LETTERS[ x % LETTERS.length ] ).join( '' );

export class Link {

	/** ways: leave some out for tests. ice: own STUN and TURN servers */
	constructor( code, { url = '/api/race', ways = [ 'near', 'straight' ], ice = ICE } = {} ) {

		Object.assign( this, { code, url, ways, ice, state: 'opening', side: 0, linked: false, near: false, onjoin: null, onleave: null, onfast: null, onsure: null, onstate: null } );
		this.me = some(); this.key = some(); this.peer = ''; this.wait = 800; this.out = 1; this.next = 1; this.kept = []; this.early = []; this.ahead = new Map(); this.inbox = []; this.tries = 0; this.closed = false;
		if ( ways.includes( 'near' ) && typeof BroadcastChannel !== 'undefined' ) { this.air = new BroadcastChannel( 'race ' + code ); this.air.onmessage = ( { data: o } ) => { if ( ! o || o.to !== this.me || o.f !== this.peer ) return; this.nearAt = performance.now(); if ( ! this.near ) { this.near = true; this.aside( {} ); this.drop(); this.repeat(); this.say(); } if ( o.r instanceof Float32Array ) this.onfast?.( o.r ); else if ( typeof o.s === 'string' ) this.common( read( o.s ) ); }; }
		this.bye = () => this.close(); addEventListener( 'pagehide', this.bye ); this.open();

	}
	/** near, straight or server: how the words go at the moment */
	get way() { return this.near ? 'near' : this.straight ? 'straight' : 'server'; }
	get straight() { return this.quick?.readyState === 'open' && this.firm?.readyState === 'open'; }
	say( state = this.state ) { this.state = state; this.onstate?.( state ); }

	// ---------------------------------------------------------------- the server
	open() {

		if ( this.closed ) return; const u = new URL( this.url, location.href ); u.protocol = u.protocol.replace( 'http', 'ws' ); u.search = `?room=${ encodeURIComponent( this.code ) }&key=${ this.key }`; const ws = this.ws = new WebSocket( u ); ws.binaryType = 'arraybuffer';
		ws.onmessage = ( { data } ) => { if ( ws !== this.ws ) return; if ( typeof data !== 'string' ) return this.row( data ); if ( data === 'pong' ) return; const own = data[ 0 ] === '!', o = read( own ? data.slice( 1 ) : data ); if ( ! o ) return; if ( own ) this.server( o ); else this.hand( o ); };
		ws.onclose = ( e ) => { if ( ws !== this.ws || this.closed ) return; this.ws = null; if ( this.linked ) this.waits(); else this.say( 'off' ); setTimeout( () => this.open(), this.wait ); this.wait = Math.min( this.wait * 1.7, 8000 ); };
		clearInterval( this.beat ); this.beat = setInterval( () => { if ( this.ws?.readyState === 1 ) this.ws.send( 'ping' ); if ( this.near ) { this.aside( {} ); if ( performance.now() - this.nearAt > 5000 ) this.lost(); } }, 2000 ); //  also keeps the line open

	}
	server( o ) { if ( o.k === 'room' ) { this.wait = 800; this.seat = o.side ? 1 : 0; if ( ! this.linked ) this.side = this.seat; if ( o.there ) this.post( { h: this.me } ); else if ( this.linked ) this.waits(); else this.say( 'alone' ); } else if ( o.k === 'came' ) this.post( { h: this.me } ); else if ( o.k === 'gone' ) this.waits(); else if ( o.k === 'full' ) { const ws = this.ws; this.ws = null; ws.close(); this.say( 'full' ); setTimeout( () => this.open(), 4000 ); } }
	post( o ) { if ( this.ws?.readyState === 1 ) this.ws.send( JSON.stringify( o ) ); }

	// ---------------------------------------------------------------- the other browser
	hand( o ) {

		if ( typeof o.h === 'string' ) this.met( o.h.slice( 0, 16 ) ); else if ( ! this.linked ) return;
		else if ( o.s ) this.describe( o.s ).catch( ( e ) => console.warn( 'link:', String( e ) ) ); else if ( o.w ) { if ( this.pc ) this.fell( false ); } else if ( o.c ) { if ( this.pc?.remoteDescription ) this.pc.addIceCandidate( o.c ).catch( () => {} ); else if ( this.early.length < 50 ) this.early.push( o.c ); } else this.common( o );

	}
	/** What can come on every way: numbered messages and receipts. */
	common( o ) {

		if ( ! o ) return; if ( o.b ) return this.lost(); if ( typeof o.a === 'number' ) { while ( this.kept.length && this.kept[ 0 ].n <= o.a ) this.kept.shift(); return; } if ( ! Array.isArray( o.m ) || typeof o.m[ 0 ] !== 'number' ) return;
		const [ n, m ] = o.m; if ( n >= this.next && n < this.next + 1000 && m && typeof m === 'object' ) this.ahead.set( n, m ); while ( this.ahead.has( this.next ) ) { const q = this.ahead.get( this.next ); this.ahead.delete( this.next ++ ); this.onsure?.( q ); }
		this.receipt ??= setTimeout( () => { this.receipt = undefined; this.send( JSON.stringify( { a: this.next - 1 } ) ); }, 300 );

	}
	met( id ) {

		clearTimeout( this.patience ); this.patience = undefined; if ( id === this.peer ) { if ( ! this.straight && ! this.near ) this.repeat(); return; } //           the same visit, only a line was gone
		if ( this.linked ) this.lost(); this.peer = id; this.linked = true; this.side = this.seat; this.out = this.next = 1; this.kept = []; this.early = []; this.ahead.clear(); this.tries = 0; this.aside( {} ); this.search = setTimeout( () => this.call(), this.air ? 200 : 0 ); this.say( 'linked' ); this.onjoin?.( this.side );

	}
	waits() { if ( this.straight || this.near ) return; this.patience ??= setTimeout( () => { this.patience = undefined; if ( ! this.straight && ! this.near ) this.lost(); }, PATIENCE ); }
	lost() { clearTimeout( this.patience ); clearTimeout( this.search ); this.patience = undefined; this.drop(); this.near = false; if ( ! this.linked ) return; this.linked = false; this.peer = ''; this.say( this.ws?.readyState === 1 ? 'alone' : 'off' ); this.onleave?.(); }
	aside( o ) { this.air?.postMessage( { f: this.me, to: this.peer, ...o } ); }

	// ---------------------------------------------------------------- the straight way: side 0 offers, side 1 answers
	call() { if ( this.near || this.side || this.tries >= 3 || ! this.linked || ! this.ways.includes( 'straight' ) || typeof RTCPeerConnection === 'undefined' ) return; this.tries ++; const pc = this.make(); pc.createOffer().then( ( o ) => pc.setLocalDescription( o ) ).then( () => { if ( pc === this.pc ) this.post( { s: pc.localDescription } ); } ).catch( ( e ) => console.warn( 'link:', String( e ) ) ); }
	make() {

		this.drop(); const pc = this.pc = new RTCPeerConnection( { iceServers: this.ice } ), quick = this.quick = pc.createDataChannel( 'quick', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 } ), firm = this.firm = pc.createDataChannel( 'firm', { negotiated: true, id: 1 } );
		quick.binaryType = 'arraybuffer'; quick.onmessage = ( e ) => { if ( pc === this.pc && e.data instanceof ArrayBuffer ) this.row( e.data ); }; firm.onmessage = ( e ) => { if ( pc === this.pc && typeof e.data === 'string' && e.data.length <= LONG ) this.common( read( e.data ) ); };
		quick.onopen = firm.onopen = () => { if ( pc === this.pc && this.straight ) { clearTimeout( this.patience ); this.patience = undefined; this.repeat(); this.say(); } }; quick.onclose = firm.onclose = () => { if ( pc === this.pc ) this.fell( true ); };
		pc.onicecandidate = ( e ) => { if ( e.candidate && pc === this.pc ) this.post( { c: e.candidate.toJSON() } ); }; pc.onconnectionstatechange = () => { if ( pc !== this.pc ) return; clearTimeout( this.broken ); if ( pc.connectionState === 'failed' ) this.fell( true ); else if ( pc.connectionState === 'disconnected' ) this.broken = setTimeout( () => { if ( pc === this.pc ) this.fell( true ); }, 2500 ); }; return pc;

	}
	async describe( s ) {

		if ( ! [ 'offer', 'answer' ].includes( s.type ) || typeof s.sdp !== 'string' || this.near || ! this.ways.includes( 'straight' ) || typeof RTCPeerConnection === 'undefined' ) return; const pc = s.type === 'offer' ? this.make() : this.pc; if ( ! pc ) return; await pc.setRemoteDescription( { type: s.type, sdp: s.sdp } ); if ( pc !== this.pc ) return;
		for ( const c of this.early.splice( 0 ) ) pc.addIceCandidate( c ).catch( () => {} ); if ( s.type === 'offer' ) { await pc.setLocalDescription( await pc.createAnswer() ); if ( pc === this.pc ) this.post( { s: pc.localDescription } ); }

	}
	/** Broken or not to be found: over the server again, and another try later. */
	fell( tell ) { this.drop(); if ( tell ) this.post( { w: 1 } ); if ( this.ws?.readyState === 1 ) this.repeat(); else this.waits(); this.say(); clearTimeout( this.search ); this.search = setTimeout( () => this.call(), 4000 ); }
	drop() { clearTimeout( this.broken ); const { pc, quick, firm } = this; this.pc = this.quick = this.firm = null; for ( const c of [ quick, firm ] ) if ( c ) { c.onopen = c.onclose = c.onmessage = null; c.close(); } if ( pc ) { pc.onicecandidate = pc.onconnectionstatechange = null; pc.close(); } }

	// ---------------------------------------------------------------- messages
	fast( m ) { if ( ! this.linked ) return; if ( this.near ) this.aside( { r: m } ); else if ( this.straight ) { if ( this.quick.bufferedAmount < JAM ) try { this.quick.send( m ); } catch { /* it closes just now */ } } else if ( this.ws?.readyState === 1 && this.ws.bufferedAmount < JAM ) this.ws.send( m ); }
	sure( o ) { if ( ! this.linked ) return; const n = this.out ++, text = JSON.stringify( { m: [ n, o ] } ); this.kept.push( { n, text } ); this.send( text ); }
	send( text ) { try { if ( this.near ) this.aside( { s: text } ); else if ( this.straight ) this.firm.send( text ); else if ( this.ws?.readyState === 1 ) this.ws.send( text ); } catch { /* it is kept and sent again */ } }
	repeat() { for ( const q of this.kept ) this.send( q.text ); }
	row( b ) { if ( this.linked && b.byteLength > 0 && b.byteLength <= ROW && b.byteLength % 4 === 0 ) this.onfast?.( new Float32Array( b ) ); }

	close() { if ( this.closed ) return; if ( this.linked ) { const t = '{"b":1}'; if ( this.near ) this.aside( { s: t } ); if ( this.straight ) this.firm.send( t ); if ( this.ws?.readyState === 1 ) this.ws.send( t ); } this.closed = true; removeEventListener( 'pagehide', this.bye ); clearInterval( this.beat ); clearTimeout( this.patience ); clearTimeout( this.search ); this.ws?.close(); this.air?.close(); const pc = this.pc; if ( this.straight ) { this.pc = this.quick = this.firm = null; setTimeout( () => pc?.close(), 300 ); } else this.drop(); }

}
