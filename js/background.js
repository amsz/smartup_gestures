Array.prototype.contains=function (ele) {
    for (var i=0;i<this.length;i++){
        if (this[i]==ele){
            return true;
        }
	}
	return false;
}
Array.prototype.containsAll=function(ele){
	var arraylen=ele.length;
	if(this.length<arraylen){return false;}
	for(var i=0;i<arraylen;i++){
		if(!this.contains(ele[i])){
			return false;
			break;
		}else{
			if(i==arraylen-1){
				return true;
			}
		}
	}
}

var devMode=false;
var	config,
	defaultConf,
	_SYNC,
	browserType,
	timerSaveConf;
let localConfig;

//check browser
if(navigator.userAgent.toLowerCase().indexOf("firefox")!=-1){
	browserType="fx";
}else if(navigator.userAgent.toLowerCase().indexOf("edge")!=-1){
	browserType="msg";
}else{
	browserType="cr";
}
if(browserType!="cr"){
	chrome=browser;
	chrome.storage.sync=chrome.storage.local;
}

if(!devMode){console.log=function(){return;}}

var swMeta={};
var configReady=false;
var configReadyPromise=null;
var creatingOffscreen=null;
var initCTMQueue=Promise.resolve();
var autoreloadTimers={};

function getMeta(key){
	return Object.prototype.hasOwnProperty.call(swMeta,key)?swMeta[key]:null;
}
function setMeta(key,val){
	swMeta[key]=String(val);
	if(chrome.storage&&chrome.storage.local){
		chrome.storage.local.set({_su_meta:swMeta},function(){void chrome.runtime.lastError;});
	}
}
function removeMeta(key){
	delete swMeta[key];
	if(chrome.storage&&chrome.storage.local){
		chrome.storage.local.set({_su_meta:swMeta},function(){void chrome.runtime.lastError;});
	}
}
function safeSendRuntimeMessage(msg){
	try{
		chrome.runtime.sendMessage(msg,function(){void chrome.runtime.lastError;});
	}catch(e){}
}
function saveSessionState(key,val){
	if(chrome.storage&&chrome.storage.session){
		var obj={};
		obj[key]=val;
		chrome.storage.session.set(obj,function(){void chrome.runtime.lastError;});
	}
}
async function blobToDataUrl(blob){
	var buffer=await blob.arrayBuffer();
	var bytes=new Uint8Array(buffer);
	var binary="";
	var chunk=0x8000;
	for(var i=0;i<bytes.length;i+=chunk){
		binary+=String.fromCharCode.apply(null,bytes.subarray(i,i+chunk));
	}
	return "data:"+(blob.type||"application/octet-stream")+";base64,"+btoa(binary);
}
function execScript(tabId,opts){
	if(!tabId&&tabId!==0){return Promise.resolve();}
	if(!(chrome.scripting&&chrome.scripting.executeScript)){return Promise.resolve();}
	var target={tabId:tabId};
	if(opts.allFrames){target.allFrames=true;}
	var injection={target:target};
	if(opts.files){injection.files=opts.files;}
	if(opts.func){injection.func=opts.func;}
	if(opts.args){injection.args=opts.args;}
	if(opts.world){injection.world=opts.world;}
	return Promise.resolve(chrome.scripting.executeScript(injection)).catch(function(){});
}
async function ensureOffscreenDocument(){
	var offscreenUrl=chrome.runtime.getURL("html/offscreen.html");
	if(chrome.runtime.getContexts){
		var contexts=await chrome.runtime.getContexts({
			contextTypes:["OFFSCREEN_DOCUMENT"],
			documentUrls:[offscreenUrl]
		});
		if(contexts&&contexts.length>0){return;}
	}else if(typeof clients!=="undefined"&&clients.matchAll){
		var matched=await clients.matchAll();
		for(var i=0;i<matched.length;i++){
			if(matched[i].url===offscreenUrl){return;}
		}
	}
	if(creatingOffscreen){
		await creatingOffscreen;
		return;
	}
	creatingOffscreen=chrome.offscreen.createDocument({
		url:"html/offscreen.html",
		reasons:["CLIPBOARD","DOM_PARSER"],
		justification:"Clipboard operations and XML/HTML parsing for smartUp actions"
	});
	try{
		await creatingOffscreen;
	}finally{
		creatingOffscreen=null;
	}
}
async function sendToOffscreen(payload){
	await ensureOffscreenDocument();
	var msg=Object.assign({},payload,{target:"offscreen"});
	return new Promise(function(resolve,reject){
		chrome.runtime.sendMessage(msg,function(resp){
			if(chrome.runtime.lastError){
				reject(new Error(chrome.runtime.lastError.message));
				return;
			}
			resolve(resp);
		});
	});
}
async function clipboardWrite(text){
	try{
		await sendToOffscreen({action:"clipboardWrite",text:text});
	}catch(e){
		console.log(e);
	}
}
async function clipboardRead(){
	try{
		var resp=await sendToOffscreen({action:"clipboardRead"});
		return resp&&resp.ok?(resp.text||""):"";
	}catch(e){
		console.log(e);
		return "";
	}
}
function ensureReady(){
	if(configReady&&config){return Promise.resolve();}
	if(configReadyPromise){return configReadyPromise;}
	configReadyPromise=new Promise(function(resolve){
		chrome.storage.local.get(["_su_meta"],function(localItems){
			void chrome.runtime.lastError;
			if(localItems&&localItems._su_meta&&typeof localItems._su_meta==="object"){
				swMeta=localItems._su_meta;
			}
			var finishLoad=function(){
				loadConfig(false,null,function(){
					configReady=true;
					resolve();
				});
			};
			if(chrome.storage&&chrome.storage.session){
				chrome.storage.session.get(["_su_pretab","_su_autoreload","_su_permissions","_su_scroll","_su_zoom","_su_next"],function(sess){
					void chrome.runtime.lastError;
					if(sess){
						if(Array.isArray(sess._su_pretab)){sub.cons.pretab=sess._su_pretab;}
						if(sess._su_autoreload&&typeof sess._su_autoreload==="object"){sub.cons.autoreload=sess._su_autoreload;}
						if(sess._su_permissions&&typeof sess._su_permissions==="object"){sub.cons.permissions=sess._su_permissions;}
						if(sess._su_scroll&&typeof sess._su_scroll==="object"){sub.cons.scroll=sess._su_scroll;}
						if(sess._su_zoom!==undefined){sub.cons.zoom=sess._su_zoom;}
						if(sess._su_next&&typeof sess._su_next==="object"){sub.cons.next=sess._su_next;}
					}
					finishLoad();
				});
			}else{
				finishLoad();
			}
		});
	});
	return configReadyPromise;
}

var getDefault={
	i18n:function(str){
		var _i18n=chrome.i18n.getMessage(str);
		return _i18n?_i18n:str;
		//msg cant return chrome.i18n.getMessage("");
	},
	value:function(){
		var	config={
				version:46,
				plus:{},
				apps:{
					appslist:{
						n_closebox:true
					}
				},
				general:{
					settings:{
						timeout:true,
						timeoutvalue:2000,
						timeout_nomenu:true,
						minlength:10,
						autosave:true,
						icon:true,
						theme:"colorful",
						notif:false,
						appnotif:false,
						esc:true
					},
					fnswitch:{
						fnmges:true,
						fnsdrg:true,
						fndrg:false,
						fnrges:false,
						fnwges:false,
						fnpop:false,
						fnicon:false,
						fnctm:false,
						fndca:false
					},
					engine:{
						txtengine:[
							{name:"Google",content:"https://www.google.com/search?q=%s"},
							{name:"Bing",content:"http://www.bing.com/search?q=%s"}
						],
						imgengine:[
							{name:"Google Images",content:"https://www.google.com/searchbyimage?image_url=%s"},
							{name:"Bing Images",content:"http://www.bing.com/images/searchbyimage?&imgurl=%s"}
						]
					},
					script:{
						script:[
							{name:"Test Script",content:"alert('test script 1.')"},
							{name:"Test Script2",content:"alert('test script 2.')"}
						]
					},
					linux:{
						cancelmenu:true
					},
					sync:{
						autosync:true
					},
					exclusion:{
						exclusion:false,
						exclusiontype:"black",
						black:["*.test.com/*"],
						white:["*.example.com/*"]
					}
				},
				mges:{
					settings:{
						model:2,
						holdkey:"none",
						txttourl:true,
						lnktoimg:false
					},
					ui:{
						line:{
							enable:true,
							color:"#3369E8",
							width:3,
							opacity:90
						},
						direct:{
							enable:false,
							color:"#8e9bd5",
							width:32,
							opacity:80,
							style:"center"
						},
						tip:{
							enable:true,
							color:"#ffffff",
							bgcolor:"#5677fc",
							width:18,
							opacity:80,
							style:"follow",//center hover
							withdir:false
						},
						note:{
							enable:true,
							color:"#f75620",
							opacity:90,
							width:12,
							style:"hover"
						},
						allaction:{
							enable:false,
							color:"#ffffff",
							bgcolor:"#576f71",
							width:24,
							opacity:70,
							style:"ui_bottom"
						}
					},
					actions:[
						{
							direct:"L",
							name:"back"
						},
						{
							direct:"R",
							name:"forward"
						},
						{
							direct:"U",
							name:"scroll",
							mydes:{type:true,value:getDefault.i18n("init_scroll_up")},
							selects:[{type:"n_scroll",value:"s_up"}],
							checks:[{type:"n_effect",value:true}]
						},
						{
							direct:"D",
							name:"scroll",
							mydes:{type:true,value:getDefault.i18n("init_scroll_down")},
							selects:[{type:"n_scroll",value:"s_down"}],
							checks:[{type:"n_effect",value:true}]
						},
						{
							direct:"RU",
							name:"scroll",
							mydes:{type:true,value:getDefault.i18n("init_scroll_top")},
							selects:[{type:"n_scroll",value:"s_top"}],
							checks:[{type:"n_effect",value:true}]
						},
						{
							direct:"RD",
							name:"scroll",
							mydes:{type:true,value:getDefault.i18n("init_scroll_bottom")},
							selects:[{type:"n_scroll",value:"s_bottom"}],
							checks:[{type:"n_effect",value:true}]
						},
						{
							direct:"DL",
							name:"newtab",
							selects:[
								{type:"n_optype",value:"n_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"DR",
							name:"close",
							mydes:{type:true,value:getDefault.i18n("init_close_current")},
							selects:[
								{type:"n_tab",value:"s_current"},
								{type:"n_close_sel",value:"s_default"}
							],
							checks:[
								{type:"n_close_keep",value:false},
								{type:"n_closePin",value:false},
								{type:"n_closeConfirm",value:true}
							]
						},
						{
							direct:"UL",
							name:"switchtab",
							mydes:{type:true,value:getDefault.i18n("init_switch_left")},
							selects:[
								{type:"n_tab_lrhl",value:"s_left"}
							]
						},
						{
							direct:"UR",
							name:"switchtab",
							mydes:{type:true,value:getDefault.i18n("init_switch_right")},
							selects:[
								{type:"n_tab_lrhl",value:"s_right"}
							]
						},
						{
							direct:"DRL",
							name:"reopen"
						},
						{
							direct:"LU",
							name:"txtsearch",
							selects:[
								{type:"n_txtengine",value:"0"},
								{type:"n_encoding",value:"s_uri"},
								{type:"n_optype",value:"s_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"LD",
							name:"txtsearch",
							mydes:{type:true,value:getDefault.i18n("init_searchtxt_bg")},
							selects:[
								{type:"n_txtengine",value:"0"},
								{type:"n_encoding",value:"s_uri"},
								{type:"n_optype",value:"s_back"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"UD",
							name:"reload",
							mydes:{type:true,value:getDefault.i18n("init_reload_current")},
							selects:[{type:"n_tab",value:"s_current"}],
							checks:[{type:"n_reload_clear",value:false}]
						},
						{
							direct:"UDU",
							name:"reload",
							mydes:{type:true,value:getDefault.i18n("init_reload_clear")},
							selects:[{type:"n_tab",value:"s_current"}],
							checks:[{type:"n_reload_clear",value:true}]
						},
						{
							direct:"DRU",
							name:"appslist"
						},
						{
							direct:"RDLU",
							name:"optionspage"
						}
					]
				},
				sdrg:{
					settings:{
						holdkey:"ctrl",
						holdimgkey:"alt",
						drgbox:false,
						drgtobox:true,
						drgurl:true,
						drgimg:true,
						txt:true,
						lnk:true,
						img:true,
						draggable:true
					},
					tsdrg:[
						{
							direct:"L",
							name:"txtsearch",
							mydes:{type:true,value:getDefault.i18n("init_searchtxt_bg")},
							selects:[
								{type:"n_txtengine",value:"0"},
								{type:"n_encoding",value:"s_uri"},
								{type:"n_optype",value:"s_back"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"U",
							name:"none"
							
						},
						{
							direct:"R",
							name:"txtsearch",
							selects:[
								{type:"n_txtengine",value:"0"},
								{type:"n_encoding",value:"s_uri"},
								{type:"n_optype",value:"s_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"D",
							name:"copytxt"
						},
						{
							direct:"l",
							name:"none"
						},
						{
							direct:"u",
							name:"none"
						},
						{
							direct:"r",
							name:"none"
						},
						{
							direct:"d",
							name:"none"
						}
					],
					lsdrg:[
						{
							direct:"L",
							name:"openlnk",
							mydes:{type:true,value:getDefault.i18n("init_openlnk_bg")},
							selects:[
								{type:"n_optype",value:"s_back"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"U",
							name:"none"
							
						},
						{
							direct:"R",
							name:"openlnk",
							selects:[
								{type:"n_optype",value:"s_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"D",
							name:"none"
						},
						{
							direct:"l",
							name:"none"
						},
						{
							direct:"u",
							name:"none"
						},
						{
							direct:"r",
							name:"none"
						},
						{
							direct:"d",
							name:"none"
						}
					],
					isdrg:[
						{
							direct:"L",
							name:"openimg",
							mydes:{type:true,value:getDefault.i18n("init_openimg_bg")},
							selects:[
								{type:"n_optype",value:"s_back"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"U",
							name:"none"
							
						},
						{
							direct:"R",
							name:"openimg",
							selects:[
								{type:"n_optype",value:"s_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"D",
							name:"none"
						},
						{
							direct:"l",
							name:"none"
						},
						{
							direct:"u",
							name:"none"
						},
						{
							direct:"r",
							name:"none"
						},
						{
							direct:"d",
							name:"none"
						}
					],
				},	
				drg:{
					settings:{
						holdkey:"ctrl",
						holdimgkey:"alt",
						drgbox:false,
						drgtobox:true,
						drgurl:true,
						drgimg:true,
						txt:true,
						lnk:true,
						img:true,
						draggable:true
					},
					ui:{
						line:{
							enable:false,
							color:"#008080",
							width:3,
							opacity:90
						},
						direct:{
							enable:false,
							color:"#8e9bd5",
							width:32,
							opacity:80,
							style:"center"
						},
						tip:{
							enable:true,
							color:"#000000",
							bgcolor:"#cbc8f9",
							width:18,
							opacity:80,
							style:"follow",
							withdir:true
						},
						note:{
							enable:true,
							color:"#f75620",
							opacity:90,
							width:12,
							style:"hover"
						},
						allaction:{
							enable:false,
							color:"#ffffff",
							bgcolor:"#576f71",
							width:24,
							opacity:70,
							style:"ui_bottom"
						}
					},
					tdrg:[
						{
							direct:"L",
							name:"txtsearch",
							mydes:{type:true,value:getDefault.i18n("init_searchtxt_bg")},
							selects:[
								{type:"n_txtengine",value:"0"},
								{type:"n_encoding",value:"s_uri"},
								{type:"n_optype",value:"s_back"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"R",
							name:"txtsearch",
							selects:[
								{type:"n_txtengine",value:"0"},
								{type:"n_encoding",value:"s_uri"},
								{type:"n_optype",value:"s_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"LDR",
							name:"copytxt"
						}
					],
					ldrg:[
						{
							direct:"L",
							name:"openlnk",
							mydes:{type:true,value:getDefault.i18n("init_openlnk_bg")},
							selects:[
								{type:"n_optype",value:"s_back"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"R",
							name:"openlnk",
							selects:[
								{type:"n_optype",value:"s_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"LDR",
							name:"copylnkurl"
						}
					],
					idrg:[
						{
							direct:"L",
							name:"imgsearch",
							mydes:{type:true,value:getDefault.i18n("init_searchimg_bg")},
							selects:[
								{type:"n_imgengine",value:"0"},
								{type:"n_encoding",value:"s_uri"},
								{type:"n_optype",value:"s_back"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"R",
							name:"imgsearch",
							selects:[
								{type:"n_imgengine",value:"0"},
								{type:"n_encoding",value:"s_uri"},
								{type:"n_optype",value:"s_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"U",
							name:"openimg",
							selects:[
								{type:"n_optype",value:"s_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"LDR",
							name:"copyimgurl"
						}
					]
				},
				rges:{
					actions:[
						{
							name:"switchtab",
							mydes:{type:true,value:getDefault.i18n("init_switch_right")},
							selects:[
								{type:"n_tab_lrhl",value:"s_right"}
							]
						},
						{
							name:"switchtab",
							mydes:{type:true,value:getDefault.i18n("init_switch_left")},
							selects:[
								{type:"n_tab_lrhl",value:"s_left"}
							]
						}
					]
				},
				wges:{
					actions:[
						{
							name:"none"
						},
						{
							name:"none"
						},
						{
							name:"switchtab",
							mydes:{type:true,value:getDefault.i18n("init_switch_left")},
							selects:[
								{type:"n_tab_lrhl",value:"s_left"}
							]
						},
						{
							name:"switchtab",
							mydes:{type:true,value:getDefault.i18n("init_switch_right")},
							selects:[
								{type:"n_tab_lrhl",value:"s_right"}
							]
						}
					]
				},
				pop:{
					settings:{
						type:"front",
						last:false
					},
					actions:[
						{
							name:"reload",
							mydes:{type:true,value:getDefault.i18n("init_reload_current")},
							selects:[{type:"n_tab",value:"s_current"}],
							checks:[{type:"n_reload_clear",value:false}]
						},
						{
							name:"newtab",
							selects:[
								{type:"n_optype",value:"n_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						}
					]
				},
				icon:{
					settings:{
						type:"back",
						tip:true
					},
					actions:[
						{
							name:"newtab",
							selects:[
								{type:"n_optype",value:"n_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						}
					]
				},
				ctm:{
					settings:{
						disable:true,
						opt:true,
						fnswitch:false,
						homepage:true
					},
					actions:[
						{
							name:"newtab",
							selects:[
								{type:"n_optype",value:"n_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						}
					]
				},
				touch:{
					settings:{
						txttourl:true,
						lnktoimg:false
					},
					ui:{
						line:{
							enable:false,
							color:"#808080",
							width:5,
							opacity:50
						},
						direct:{
							enable:false,
							color:"#8e9bd5",
							width:32,
							opacity:80,
							style:"center"
						},
						tip:{
							enable:true,
							color:"#ffffff",
							bgcolor:"#5677fc",
							width:18,
							opacity:80,
							style:"leftbottom",
							withdir:false
						},
						note:{
							enable:false,
							color:"#f75620",
							opacity:90,
							width:12,
							style:"hover"
						},
						allaction:{
							enable:false,
							color:"#ffffff",
							bgcolor:"#576f71",
							width:24,
							opacity:70,
							style:"ui_bottom"
						}
					},
					actions:[
						{
							direct:"DL",
							name:"newtab",
							selects:[
								{type:"n_optype",value:"n_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[{type:"n_pin",value:false}]
						},
						{
							direct:"DR",
							name:"close",
							mydes:{type:true,value:getDefault.i18n("init_close_current")},
							selects:[
								{type:"n_tab",value:"s_current"},
								{type:"n_close_sel",value:"s_default"}
							],
							checks:[
								{type:"n_close_keep",value:false}
							]
						},
						{
							direct:"DRL",
							name:"reopen"
						},
						{
							direct:"DRU",
							name:"appslist"
						},
						{
							direct:"RDLU",
							name:"optionspage"
						}
					]
				},
				dca:{
					settings:{
						keytype:"none",
						hotkey:"ctrl",
						cuskey:"",
						confirm:false,
						box:false,
						selnothing:true
					},
					actions:[
						{
							name:"newtab",
							selects:[
								{type:"n_optype",value:"n_new"},
								{type:"n_position",value:"s_default"}
							],
							checks:[
								{type:"n_pin",value:false}
							]
						}
					]
				},
				ksa:{
					settings:{
						timeout:1000
					},
					actions:[{
						name:"newtab",
						selects:[
							{type:"n_optype",value:"n_new"},
							{type:"n_position",value:"s_default"}
						],
						checks:[
							{type:"n_pin",value:false}
						],
						codes:[78,69,87],
						ctrl:false,
						alt:false,
						shift:false						
					}]
				},
				about:{
					donatedev:{
						ad:true
					}
				}
			}	
		switch(navigator.language.toLowerCase()){
			case"zh-cn":
				var OBJ={};
				OBJ.name="\u767e\u5ea6";
				OBJ.content="http://www.baidu.com/s?wd=%s";
				config.general.engine.txtengine.push(OBJ);
				var imgobj={};
				imgobj.name="\u767e\u5ea6";
				imgobj.content="http://image.baidu.com/pcdutu?queryImageUrl=%s";
				config.general.engine.imgengine.push(imgobj);
				break;
			case"ru":
				var OBJ={};
				OBJ.name="\u042f\u043d\u0434\u0435\u043a\u0441";
				OBJ.content="http://www.yandex.com/yandsearch?text=%s";
				config.general.engine.txtengine.push(OBJ);
				break;
		}
		return config
	}
}
defaultConf=getDefault.value();
let loadLocalConfig=function(){
	chrome.storage.local.get(function(items){
		localConfig=items.local;
	})
}
let loadConfig=function(noInit,type,callback){
	function needInit(){
		//if(!config.version){config.version=37;}
		sub.init();
		if(typeof callback==="function"){callback();}
		return;
		if(noInit){

		}else{
			sub.init();
		}
	}
	if(!type){
		if(chrome.storage.sync){
			if(getMeta("sync")==null){
				setMeta("sync","true");
				type="sync";
			}else{
				type=getMeta("sync")=="true"?"sync":"local";
			}
		}else{
			setMeta("sync","false");
			type="local";
		}
	}
	if(type=="sync"){
		chrome.storage.sync.get(function(items){
			if(!items.general){
				config=getDefault.value();
				chrome.storage.sync.set(config,function(){});
			}else{
				config=items;
			}
			needInit();
			//sub.init();
		});
	}else{
		chrome.storage.local.get(function(items){
			if(items.version&&items.version<41){//for old version
				console.log("old")
				config=items;
			}else{
				if(!items.config){
					let _obj={};
					config=getDefault.value();
					_obj.config=config;
					chrome.storage.local.set(_obj,function(){
						console.log("set defaultConfig to local")
					});
				}else{
					config=items.config;
				}				
			}
			needInit();
			//sub.init();
		});
	}
}

var appConfmodel={
	rss:{feed:["https://www.cnet.com/rss/news/"],n_optype:"s_back",n_position:"s_default",n_pin:false,n_closebox:false},
	tablist:{n_closebox:true},
	recentbk:{n_optype:"s_back",n_position:"s_default",n_pin:false,n_num:10,n_closebox:false},
	recentht:{n_optype:"s_back",n_position:"s_default",n_pin:false,n_num:10,n_closebox:false},
	speaker:{n_rate:1,n_pitch:1,n_volume:1,n_gender:"s_female",n_voicename:"native"},
	appslist:{n_closebox:true},
	recentclosed:{n_num:10,n_closebox:true},
	synced:{n_closebox:true},
	jslist:{n_closebox:true},
	homepage:{n_optype:"s_new",n_position:"s_default",n_pin:false,n_closebox:true,n_homepage_icon:true,n_homepage_bg:true,n_homepage_resize:true,n_homepage_last:true,type:"topsites",sitegroup:[chrome.i18n.getMessage("homepage_groupdefault")],sites:[[{title:"smartUp Gestures",url:"https://smartup.zimoapps.com/"}]],site:[{title:"Google",url:"https://www.google.com"}]},
	tbkjx:{n_num:50,n_optype:"s_new",n_position:"s_default",n_pin:false},
	extmgm:{n_uninstallconfirm:true,n_enableallconfirm:true,n_disableallconfirm:true,always:[]/*,group:[chrome.i18n.getMessage("extmgm_gplast"),chrome.i18n.getMessage("extmgm_gpalways")],exts:[]*/},
	notepad:{
		n_notepad_delconfirm:true,
		n_notepad_switchsave:true,
		n_notepad_last:true
	},
	shorturl:{
		n_qr:true,
		n_suyourls:true,
		n_yourls:"",
		n_sign:""
	}
}

var sub={
	temp:{
		zoom:[]
	},
	cons:{
		pretab:[],
		fullstate:null,
		per_write:false,
		scroll:{},
		crversion:((navigator.userAgent.match(/Chrome\/([^\s]+)/)||[])[1]||""),
		permissions:{},
		os:"win"
	},
	extID:chrome.runtime.id,
	checkMouseup:function(){
		if(chrome.browserSettings&&chrome.browserSettings.contextMenuShowEvent){
			browser.browserSettings.contextMenuShowEvent.set({value:"mouseup"});
			config.general.linux.cancelmenu=false;
			sub.saveConf();
		}else if(browserType=="fx"&&(getMeta("flag_mouseup")==null)&&(sub.cons.os=="linux"||sub.cons.os=="mac")){
			sub.checkPermission(["browserSettings"],null,null,sub.getI18n("perdes_browsersettings"));
			setMeta("flag_mouseup","true");
		}
	},
	init:function(){
		sub.upgrade.up();
		sub.initpers();
		sub.initIcon();
		sub.initEvent();
		(config.general.fnswitch.fnctm&&chrome.contextMenus)?sub.initCTM():null;
	},
	initEvent:function(){
		// Top-level chrome.tabs.onActivated listener handles pretab tracking in MV3
	},
	handleEvent:{
		onTabsActivated:function(info){
			console.log("s")
			sub.cons.pretab.unshift(info);
			if(sub.cons.pretab.length>50){
				sub.cons.pretab.length=50;
			}
			saveSessionState("_su_pretab",sub.cons.pretab);
		},
		onTabsRemoved:function(info){

		}
	},
	initIcon:function(){
		if(config.general.fnswitch.fnicon){
			chrome.action.setPopup({popup:""});
			if(config.icon.settings.tip){
				chrome.action.setTitle({title:config.icon.actions[0].mydes&&config.icon.actions[0].mydes.type&&config.icon.actions[0].mydes.value?config.icon.actions[0].mydes.value:sub.getI18n(config.icon.actions[0].name)});
			}
		}else{
			chrome.action.setPopup({popup:"html/popup.html"});
			chrome.action.setTitle({title:sub.getI18n("ext_name")});
		}
	},
	initCTM:function(){
		initCTMQueue=initCTMQueue.then(function(){
			return new Promise(function(resolve){
				chrome.contextMenus.removeAll(function(){
					void chrome.runtime.lastError;
					if(!config.general.fnswitch.fnctm){resolve();return;}
					sub.ctm={actions:[],fn:[],menuDisable:"su_ctm_disable",menuOpt:"su_ctm_opt",menuHomepage:"su_ctm_homepage"};
					var ctmCb=function(){void chrome.runtime.lastError;};
					for(var i=0;i<config.ctm.actions.length;i++){
						var actId="su_ctm_act_"+i;
						chrome.contextMenus.create({id:actId,contexts:["all"],title:((config.ctm.actions[i].mydes&&config.ctm.actions[i].mydes.type)?config.ctm.actions[i].mydes.value:sub.getI18n(config.ctm.actions[i].name))}, ctmCb);
						sub.ctm.actions.push({id:i,menuId:actId});
					}
					if(config.ctm.settings.fnswitch){
						chrome.contextMenus.create({id:"su_ctm_sep_1",contexts:["all"],type:"separator"}, ctmCb);
						var fnArray=["mges","sdrg","drg","rges","wges","pop","icon","ctm"];
						for(var i=0;i<fnArray.length;i++){
							var fnMenuId="su_ctm_fn_"+fnArray[i];
							chrome.contextMenus.create({id:fnMenuId,contexts:["all"],title:sub.getI18n(fnArray[i]),type:"checkbox",checked:config.general.fnswitch["fn"+fnArray[i]],enabled:(fnArray[i]=="ctm"?false:true)}, ctmCb);
							sub.ctm.fn.push({id:i,fnName:"fn"+fnArray[i],menuId:fnMenuId});
						}				
					}
					if(config.ctm.settings.homepage){
						chrome.contextMenus.create({id:"su_ctm_sep_2",contexts:["all"],type:"separator"}, ctmCb);
						chrome.contextMenus.create({id:"su_ctm_homepage",contexts:["all"],title:sub.getI18n("homepage_ctm")}, ctmCb);
					}
					if(config.ctm.settings.disable||config.ctm.settings.opt){
						chrome.contextMenus.create({id:"su_ctm_sep_3",contexts:["all"],type:"separator"}, ctmCb);
					}
					if(config.ctm.settings.disable){
						chrome.contextMenus.create({id:"su_ctm_disable",contexts:["all"],title:sub.getI18n("ctm_disable"),type:"checkbox"}, ctmCb);
					}
					if(config.ctm.settings.opt){
						chrome.contextMenus.create({id:"su_ctm_opt",contexts:["all"],title:sub.getI18n("ctm_opt")}, ctmCb);
					}
					resolve();
				});
			});
		});
	},
	CTMclick:function(info,tab){
		console.log(info);
		console.log(tab);
		var menuId=String(info.menuItemId);
		if(menuId.indexOf("su_ctm_act_")===0){
			var actIdx=parseInt(menuId.substr("su_ctm_act_".length),10);
			var theConf=config.ctm.actions[actIdx];
			if(theConf){
				sub.theConf=theConf;
				var selObj={
						lnk:info.linkUrl||"",
						txt:info.selectionText||"",
						img:info.srcUrl||"",
						str:""
					}
				console.log(selObj)
				sub.message={type:"action_ctm",selEle:selObj}
				sub.initCurrent(null,sub.theConf);
			}
			return;
		}
		if(menuId.indexOf("su_ctm_fn_")===0){
			var fnName="fn"+menuId.substr("su_ctm_fn_".length);
			if(info.checked){
				config.general.fnswitch[fnName]=true;
				if(fnName=="fndrg"){
					config.general.fnswitch.fnsdrg=false;
				}
				if(fnName=="fnsdrg"){
					config.general.fnswitch.fndrg=false;
				}
				if(fnName=="fnpop"){
					config.general.fnswitch.fnicon=false;
				}
				if(fnName=="fnicon"){
					config.general.fnswitch.fnpop=false;
				}
			}else{
				config.general.fnswitch[fnName]=false;
			}
			sub.saveConf();
			return;
		}
		if(menuId==="su_ctm_opt"){
			sub.action.optionspage();
		}
		if(menuId==="su_ctm_homepage"){
			chrome.tabs.query({highlighted:true,currentWindow:true},function(tabs){
				var theFunction=function(){
					var _appname="homepage";
					sub.initAppconf(_appname);
					chrome.topSites.get(function(sites){
						let _obj={};
							_obj.sites=sites;
							_obj.listId=getMeta("homepageListId");
							_obj.ctm=tab;
						sub.cons[_appname]=_obj;
						var t=tabs[0];
						if(t&&sub.isInjectable(t.url)){
							execScript(t.id,{
								func:function(appname){
									chrome.runtime.sendMessage({
										type:"apps_test",
										apptype:appname,
										value:typeof sue!=="undefined"&&sue.apps?sue.apps.enable:undefined,
										ctm:true,
										appjs:typeof appType!=="undefined"?appType[appname]:undefined
									},function(response){console.log(response);});
								},
								args:[_appname]
							});
						}
					});
				}
				var thepers=["topSites"];
				var theorgs;
				sub.checkPermission(thepers,theorgs,theFunction);
			})
		}
	},
	getConfValue:function(type,value){
		var _value="";
		for(var i=0;i<(sub.theConf[type]?sub.theConf[type].length:0);i++){
			if(sub.theConf[type][i].type==value){
				_value=sub.theConf[type][i].value;
				break;
			}
		}
		//value=="n_pin"?(_value=(_value=="s_pin"?true:false)):null;
		// switch(value){
		// 	case"n_reload_clear":
		// 	case"n_winincog":
		// 		_value=_value=="s_no"?false:true;
		// 		break;
		// }
		return _value;
	},
	getConfData:function(type,value){
		var _data;
		for(var i=0;i<(sub.theConf[type]?sub.theConf[type].length:0);i++){
			if(sub.theConf[type][i].type==value){
				_data=sub.theConf[type][i];
				break;
			}
		}
		return _data;
	},
	isInjectable:function(url){
		return !!(url&&(url.indexOf("http://")==0||url.indexOf("https://")==0||url.indexOf("file://")==0));
	},
	getId:function(value){
		var theId=[];
		switch(value){
			case"s_default":
				theId.push(value)
				break;
			case"s_current":
				theId.push(sub.curTab.id);
				break;
			case"s_head":
				theId.push(sub.curWin.tabs[0].id);
				break;
				chrome.tabs.query({index:0},function(tabs){
					theId.push(tabs[0].id);
				})
				break;
			case"s_last":
				theId.push(sub.curWin.tabs[sub.curWin.tabs.length-1].id);
				break;
			case"s_left":
				if(sub.curTab.index==0){
					theId.push(sub.curWin.tabs[sub.curWin.tabs.length-1].id);
					break;
				}
				for(var i=0;i<sub.curWin.tabs.length&&sub.curWin.tabs.length>1;i++){
					if(sub.curWin.tabs[i].index==sub.curTab.index-1){
						theId.push(sub.curWin.tabs[i].id);
						break;
					}
				}
				break;
			case"s_right":
				if(sub.curTab.index==sub.curWin.tabs.length-1){
					theId.push(sub.curWin.tabs[0].id);
					break;
				}
				for(var i=0;i<sub.curWin.tabs.length&&sub.curWin.tabs.length>1;i++){
					if(sub.curWin.tabs[i].index==sub.curTab.index+1){
						theId.push(sub.curWin.tabs[i].id);
						break;
					}
				}
				break;
			case"s_lefts":
				if(sub.curTab.index==0){
					// theId=false;
					// break;
					// for(var i=0;i<sub.curWin.tabs.length&&sub.curWin.tabs.length>1;i++){
					// 	if(sub.curWin.tabs[i].index>sub.curTab.index){
					// 		theId.push(sub.curWin.tabs[i].id);
					// 	}
					// }
					break;
				}
				for(var i=0;i<sub.curWin.tabs.length&&sub.curWin.tabs.length>1;i++){
					if(sub.curWin.tabs[i].index<sub.curTab.index){
						theId.push(sub.curWin.tabs[i].id);
					}
				}
				break;
			case"s_rights":
				if(sub.curTab.index==sub.curWin.tabs.length-1){
					// if(fnName&&fnName=="close"){
					// 	break;
					// }
					// for(var i=0;i<sub.curWin.tabs.length&&sub.curWin.tabs.length>1;i++){
					// 	if(sub.curWin.tabs[i].index<sub.curTab.index){
					// 		theId.push(sub.curWin.tabs[i].id);
					// 	}
					// }
					break;
				}
				for(var i=0;i<sub.curWin.tabs.length&&sub.curWin.tabs.length>1;i++){
					if(sub.curWin.tabs[i].index>sub.curTab.index){
						theId.push(sub.curWin.tabs[i].id);
					}
				}
				break;
			case"s_others":
				if(sub.curWin.tabs.length==1){
					//theId=false;
					theId=[];
					break;
				}
				for(var i=0;i<sub.curWin.tabs.length&&sub.curWin.tabs.length>1;i++){
					if(sub.curWin.tabs[i].index!=sub.curTab.index){
						theId.push(sub.curWin.tabs[i].id);
					}
				}
				break;
			case"s_all":
				for(var i=0;i<sub.curWin.tabs.length;i++){
					theId.push(sub.curWin.tabs[i].id);
				}
				break;
		}
		return theId;
	},
	getIndex:function(value,type){
		var _new=(type=="new"?true:false);
		var theIndex=[];
		switch(value){
			case"s_current":
				theIndex.push(sub.curTab.index);
				break;
			case"s_default":
				theIndex.push(false);
				break;
			case"s_head":
				theIndex.push(0);
				break;
			case"s_last":			
				if(_new){
					theIndex.push(sub.curWin.tabs.length);
				}else{
					theIndex.push(sub.curWin.tabs.length-1);
				}
				break;
			case"s_left":
				if(_new){
					theIndex.push(sub.curTab.index==0?0:sub.curTab.index);
					break;
				}
				theIndex.push(sub.curTab.index==0?sub.curWin.tabs.length-1:sub.curTab.index-1);
				break;
			case"s_right":
				if(_new){
					theIndex.push(sub.curTab.index==sub.curWin.tabs.length-1?sub.curWin.tabs.length:sub.curTab.index+1);
					break;
				}
				theIndex.push(sub.curTab.index==sub.curWin.tabs.length-1?0:sub.curTab.index+1);
				break;
		}
		return theIndex;
	},
	date:{
		date:new Date(),
		get:function(){
			var _newDate=this.date.getFullYear().toString()+((this.date.getMonth()+1)<10?("0"+(this.date.getMonth()+1)):(this.date.getMonth()+1).toString())+(this.date.getDate()<10?("0"+this.date.getDate()):this.date.getDate().toString());
			return Number(_newDate);
		},
		getTime:function(){
			return this.date.getTime();
		}
	},
	showNotif:function(type,title,txt){
		var notif={
	        	iconUrl:"icon.png",
				type:type,
				title:title,
				message:txt
			};
		chrome.notifications.create("",notif,function(){});
	},
	initAppconf:function(appname){
		if(!config.apps){config.apps={}}
		if(config.apps[appname]){
			for(var i in appConfmodel[appname]){
				console.log(i)
				if(config.apps[appname][i]===undefined){
					config.apps[appname][i]=appConfmodel[appname][i];
				}
			}
		}else{
			config.apps[appname]=appConfmodel[appname];
		}
		// if(!config.apps[appname]){
		// 	config.apps[appname]=appConfmodel[appname];
		// 	chrome.storage.sync.set(JSON.parse(JSON.stringify(config)),function(){});
		// }else{
		// 	for(var i in appConfmodel[appname]){
		// 		if(config.apps[appname][i]===undefined){
		// 			config.apps[appname][i]=appConfmodel[appname][i];
		// 		}
		// 	}
		// }
	},
	insertTest:function(appname){
		//console.log("appname")
		//chrome.tabs.sendMessage(curTab.id,{type:"apptype",apptype:appname},function(response){});
		chrome.tabs.query({active:true,currentWindow:true},function(tabs){
			var t=tabs[0];
			if(t&&sub.isInjectable(t.url)){
				execScript(t.id,{
					func:function(name){
						chrome.runtime.sendMessage({
							type:"apps_test",
							apptype:name,
							value:typeof sue!=="undefined"&&sue.apps?sue.apps.enable:undefined,
							appjs:typeof appType!=="undefined"?appType[name]:undefined
						},function(response){console.log(response);});
					},
					args:[appname]
				});
			}
		});
	},
	checkPermission:function(thepers,theorgs,theFunction,msg){
		console.log(thepers+"/"+theorgs+"/"+theFunction+"/"+msg)
		if(!chrome.permissions){
			return theFunction();
		}
		if(thepers&&theorgs){
			chrome.permissions.contains({permissions: thepers,origins:theorgs},function(result){checkPers(result)})
		}else if(thepers){
			chrome.permissions.contains({permissions: thepers},function(result){checkPers(result)})
		}else if(theorgs){
			chrome.permissions.contains({origins:theorgs},function(result){checkPers(result)})
		}
		var getPers=function(thepers,theorgs){
			sub.cons.permissions={
				pers:thepers,
				orgs:theorgs
			}
			msg?sub.cons.permissions.msg=msg:null;
			saveSessionState("_su_permissions",sub.cons.permissions);
			chrome.windows.create({url:chrome.runtime.getURL("html/getpermissions.html"),/*focused:true,*/type:"popup",width:800,height:500})
			return;
		}
		var checkPers=function(result){
			if (result) {
				theFunction();
		    }else {
		    	getPers(thepers,theorgs);
		    }
		}
	},
	setIcon:function(status,tabId,changeInfo,tab){
		switch(status){
			case"normal":
				//chrome.action.setIcon({tabId:tab.id,path:"/image/icon_bar.png"});
				break;
			case"warning":
				chrome.action.setIcon({tabId:tab.id,path:"/image/icon_warning.png"},function(){void chrome.runtime.lastError;});
				chrome.action.setTitle({tabId:tab.id,title:sub.getI18n("icon_tip")},function(){void chrome.runtime.lastError;});
				break;
		}
		//chrome.pageAction.show(tabId);
	},
	getI18n:function(str){
		return chrome.i18n.getMessage(str)||str;
	},
	checkAction:function(type,direct){
		var theName="",
			theConf="";
		for(var i=0;i<config.mges.mges.length;i++){
			if(config.mges.mges[i].direct==direct){
				theName=config.mges.mges[i].name;
				theConf=config.mges.mges[i];
				break;
			}
			if(i==config.mges.mges.length-1){
				theConf={name:null,mydes:null}
			}
		}
		sub.theConf=theConf;
		return sub.theConf;
	},
	initCurrent:function(sender,theConf){
		//sender?sub.extID=sender.id:null;
		chrome.windows.getCurrent({populate:true},function(window){
			sub.curWin=window;
			chrome.tabs.query({active:true,currentWindow:true},function(tabs){
				sub.curTab=tabs[0];
				if(sub.action[sub.theConf.name]){
					sub.action[sub.theConf.name](sub.theConf);
				}
			})
		})
	},
	action:{
		none:function(){
			chrome.tabCapture.capture({audio:true},function(stream){console.log(stream)});
			return;
		},
		//group nav
		back:function(){//chk
			if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
				execScript(sub.curTab.id,{func:function(){window.history.go(-1);}});
			}
		},
		forward:function(){//chk
			if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
				execScript(sub.curTab.id,{func:function(){window.history.go(1);}});
			}
		},
		scroll:function(){
			var _effect=sub.getConfValue("checks","n_effect"),
				_scroll=sub.getConfValue("selects","n_scroll").substr(2);
			sub.cons.scroll.effect=_effect;
			sub.cons.scroll.type=_scroll;//scrolltype;//sub.theConf.name;
			saveSessionState("_su_scroll",sub.cons.scroll);
			if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
				execScript(sub.curTab.id,{files:["js/inject/scroll.js"],allFrames:true});
			}
		},
		reload:function(){//chk
			var ids=sub.getId(sub.getConfValue("selects","n_tab"));
			var clear=sub.getConfValue("checks","n_reload_clear");
			//fix edge
			if(!chrome.tabs.reload){
				for(var i=0;ids&&i<ids.length;i++){
					execScript(ids[i],{func:function(){location.reload();}});
				}
			}
			for(var i=0;ids&&i<ids.length;i++){
				chrome.tabs.reload(ids[i],{bypassCache:clear});
			}
		},
		stop:function(){//chk
			var ids=sub.getId(sub.getConfValue("selects","n_tab"));
			for(var i=0;ids&&i<ids.length;i++){
				(function(_id){
					chrome.tabs.get(_id,function(tab){
						if(chrome.runtime.lastError){
							return;
						}
						if(tab&&sub.isInjectable(tab.url)){
							execScript(_id,{func:function(){window.stop();}});
						}
					});
				})(ids[i]);
			}
		},
		next:function(){
			if(sub.message.npok){
				sub.open(sub.message.url,sub.cons.next.optype,sub.cons.next.index,sub.cons.next.pin);
				sub.cons.next={};
				saveSessionState("_su_next",sub.cons.next);
			}else{
				sub.cons.next={};
				sub.cons.next.index=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0];
				sub.cons.next.pin=sub.getConfValue("checks","n_pin");
				sub.cons.next.optype=sub.getConfValue("selects","n_optype");
				sub.cons.next.keywds=(sub.getConfValue("texts","n_npkey_n")||sub.getConfValue("texts","n_npkey_p")).split(",");
				saveSessionState("_su_next",sub.cons.next);
				if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
					execScript(sub.curTab.id,{files:["js/namespace.js","js/inject/np.js"],allFrames:true});
				}
			}
		},
		previous:function(){
			sub.action.next();
		},
		pretab:function(){
			var ids=[],
				curTabId=sub.curTab.id;
			for(var i=0;i<sub.curWin.tabs.length;i++){
				ids.push(sub.curWin.tabs[i].id);
			}
			for(var i=1;i<sub.cons.pretab.length;i++){
				if(sub.cons.pretab[i].tabId!=curTabId&&ids.contains(sub.cons.pretab[i].tabId)){
					console.log(sub.cons.pretab[i].tabId)
					chrome.tabs.update(sub.cons.pretab[i].tabId,{active:true},function(){
						if(chrome.runtime.lastError){
							return;
						}
						//sub.cons.pretab.length=2;
					});
					break;
				}
			}

			// chrome.tabs.query({currentWindow:true},function(tabs){
			// 	var ids=[];
			// 	for(var i=0;i<tabs.length;i++){
			// 		ids.push(tabs[i].id);
			// 	}
			// 	console.log(ids);
			// 	chrome.tabs.query({active:true},function(tabs){
			// 		var curTabId=tabs[0].id;
			// 		for(var i=1;i<sub.cons.pretab.length;i++){
			// 			if(sub.cons.pretab[i].id!=curTabId&&ids.contains(sub.cons.pretab[i].tabId)){
			// 				console.log(sub.cons.pretab[i].tabId)
			// 				chrome.tabs.update(sub.cons.pretab[i].tabId,{active:true},function(){
			// 					//sub.cons.pretab.length=2;
			// 				});
			// 				break;
			// 			}
			// 		}
			// 	})
			// })

			// chrome.tabs.update(sub.cons.pretab[1].tabId,{active:true},function(){
			// 	//sub.cons.pretab.length=2;
			// });
		},
		close:function(){
			var ids=sub.getId(sub.getConfValue("selects","n_tab"),arguments.callee.name),
				selid=sub.getId(sub.getConfValue("selects","n_close_sel"))[0],
				selvalue=sub.getConfValue("selects","n_close_sel"),
				_closeKeep=sub.getConfValue("checks","n_close_keep");
			let value_closePin=sub.getConfValue("checks","n_closePin");
			let funClose=function(){
				let _funClose=function(){
					if(sub.curWin.tabs.length==ids.length&&!sub.curWin.incognito&&_closeKeep){
					//if(sub.curWin.tabs.length==1&&!sub.curWin.incognito&&_closeKeep){
						chrome.tabs.create({},function(){
							chrome.tabs.remove(ids,function(){
								if(selvalue!="s_default"){
									chrome.tabs.update(selid,{active:true},function(){
										if(chrome.runtime.lastError){
											return;
										}
									});
								}
							});
						})
					}else{
						chrome.tabs.remove(ids,function(){
							if(selvalue!="s_default"){
								chrome.tabs.update(selid,{active:true},function(){
									if(chrome.runtime.lastError){
										return;
									}
								});
							}
						});
					}					
				}
				if(ids.length>1&&sub.getConfValue("checks","n_closeConfirm")){
					chrome.tabs.sendMessage(sub.curTab.id,{type:"set_confirm"},function(response){
						if(chrome.runtime.lastError){
							_funClose();
							return;
						}
						if(response&&response.message){
							_funClose();
						}
					});
				}else{
					_funClose();
				}			
			}
			if(value_closePin){
				let ids_pinned,i=0,ii=0;
				chrome.tabs.query({pinned:true},function(tabs){
					for(i=0;i<tabs.length;i++){
						for(ii=0;ii<ids.length;ii++){
							if(tabs[i].id==ids[ii]){
								ids.splice(ii,1);
								continue;
							}
						}
					}
					funClose();
				})
			}else{
				funClose();
			}
		},
		newtab:function(){//chk
			var theTarget=sub.getConfValue("selects","n_optype"),
				theIndex=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
				thePin=sub.getConfValue("checks","n_pin");
			var theURL="";

			// var theURL="chrome://newtab";//browserType=="cr"?"chrome://newtab":"about:home";
			// if(browserType=="fx"){theURL="about:home"}

			sub.open(theURL,theTarget,theIndex,thePin,"newtab");
		},
		upperlevel:function(){
			console.log(sub.curTab)
			let _optype=sub.getConfValue("selects","n_optype"),
				_index=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
				_pin=sub.getConfValue("checks","n_pin"),
				_url="";
			//let _urlA=sub.curTab.url.split("/");
			let _urlA=sub.curTab.url;
			if(_urlA.substr(-1)=="/"){
				_urlA=_urlA.substr(0,_urlA.length-1);
			}
			let _urlB=_urlA.split("/");
			//_urlA=_urlA.split("/")
			if(_urlB.length>3){
				_urlB.length=_urlB.length-1;
			}
			let _urlC=_urlB.join("/");
			console.log(_urlA)
			console.log(_urlC);
			_url=_urlC==_urlA?"":_urlC;
			sub.open(_url,_optype,_index,_pin);
		},
		increment:function(){
			let _optype=sub.getConfValue("selects","n_optype"),
				_index=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
				_pin=sub.getConfValue("checks","n_pin"),
				_url="";
			let _urlA=sub.curTab.url;
			let _urlB=_urlA.split("/");
			let i=0,_urlC="";
			let setNum=function(txt){
				console.log(txt)
				let _array=txt.match(/(\d*)/g);
				let i=0,
					_num="",
					_numNew,
					_index;
				for(i=_array.length-1;i>-1;i--){
					console.log(_array);
					if(!isNaN(parseInt(_array[i]))){
						_num=_array[i];
						break;
					}
				}
				if(_num==""){
					return false;
				}else{
					_numNew=parseInt(_num)+1;
					if(_numNew.toString().length<_num.length){
						_numNew="0".repeat(_num.length-_numNew.toString().length)+_numNew;
					}
					_index=txt.lastIndexOf(_num);
					if(_index!=-1){
						txt=txt.substr(0,_index)+_numNew.toString()+txt.substr(_index+_num.length)
					}
					return txt;
				}
			}

			for(i=_urlB.length-1;i>2;i--){
				_urlC=_urlB[i];
				console.log(setNum(_urlC));
				if(setNum(_urlC)){
					_urlB[i]=setNum(_urlC);
					_url=_urlB.join("/");
					_url=_url==_urlA?"":_url;
					sub.open(_url,_optype,_index,_pin);
					break;
				}
			}
		},
		decrement:function(){
			let _optype=sub.getConfValue("selects","n_optype"),
				_index=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
				_pin=sub.getConfValue("checks","n_pin"),
				_url="";
			let _urlA=sub.curTab.url;
			let _urlB=_urlA.split("/");
			let i=0,_urlC="";
			let setNum=function(txt){
				console.log(txt)
				let _array=txt.match(/(\d*)/g);
				let i=0,
					_num="",
					_numNew,
					_index;
				for(i=_array.length-1;i>-1;i--){
					if(!isNaN(parseInt(_array[i]))){
						_num=_array[i];
						break;
					}
				}
				if(_num==""){
					return false;
				}else{
					_numNew=parseInt(_num)-1;
					if(_numNew.toString().length<_num.length){
						_numNew="0".repeat(_num.length-_numNew.toString().length)+_numNew;
					}
					_index=txt.lastIndexOf(_num);
					if(_index!=-1){
						txt=txt.substr(0,_index)+_numNew.toString()+txt.substr(_index+_num.length)
					}
					return txt;
				}
			}
			for(i=_urlB.length-1;i>2;i--){
				_urlC=_urlB[i];
				console.log(setNum(_urlC));
				if(setNum(_urlC)){
					_urlB[i]=setNum(_urlC);
					_url=_urlB.join("/");
					_url=_url==_urlA?"":_url;
					sub.open(_url,_optype,_index,_pin);
					break;
				}
			}
		},
		extdisable:function(){
			chrome.tabs.query({active:true,currentWindow:true},function(tabs){
				sub.curTab=tabs[0];
				chrome.tabs.sendMessage(tabs[0].id,{type:"extdisable"},function(response){});
			})
		},
		reopen:function(){
			var theFunction=function(){
				chrome.sessions.restore();
			}
			var thepers=["sessions"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		reopenincognito:function(){
			chrome.windows.create({url:sub.curTab.url,incognito:true,state:sub.getConfValue("selects","n_optype")=="s_incog"?"normal":"minimized"},function(window){
				if(!sub.getConfValue("checks","n_reopenkeep")){
					chrome.tabs.remove(sub.curTab.id);
				}
			})
		},
		open:function(){//chk
			sub.open(sub.getConfValue("texts","n_url"),sub.getConfValue("selects","n_optype"),sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],sub.getConfValue("checks","n_pin"));
		},
		openclip:function(){//chk
			var theFunction=function(){
				var theTarget=sub.getConfValue("selects","n_optype"),
					theIndex=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
					thePin=sub.getConfValue("checks","n_pin");
				clipboardRead().then(function(theURL){
					if(theURL){
						sub.open(theURL,theTarget,theIndex,thePin);
					}
				});
			}
			var thepers=["clipboardRead"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		switchtab:function(){
			var id=sub.getId(sub.getConfValue("selects","n_tab_lrhl"))[0];
			//fix contextmenu from switchtab by rges or wges
			if((sub.message.type=="action_wges"||sub.message.type=="action_rges")&&sub.message.sendValue.buttons==2){
				chrome.tabs.sendMessage(id,{type:"fix_switchtab",value:"contextmenu"},function(response){
					if(chrome.runtime.lastError){
						return;
					}
					chrome.tabs.update(id,{active:true},function(){
						if(chrome.runtime.lastError){
							return;
						}
					});
				});
			}else{
				chrome.tabs.update(id,{active:true},function(){
					if(chrome.runtime.lastError){
						return;
					}
				});
			}
		},
		move:function(){
			var index=sub.getIndex(sub.getConfValue("selects","n_position_lrhl"))[0];
			chrome.tabs.move(sub.curTab.id,{index:index},function(){
				if(chrome.runtime.lastError){
					return;
				}
			});
		},
		detach:function(){
			if(sub.curWin.tabs.length==1){return;}
			var _target=sub.getConfValue("selects","n_tab"),
				ids=sub.getId(_target);
			if(ids==false||_target=="s_all"){return;}
			chrome.windows.create({tabId:ids[0]},function(window){
				if(ids.length>1){
					ids.splice(0,1);
					chrome.tabs.move(ids,{windowId:window.id,index:-1})
				}
			})
			return;
		},
		pin:function(){
			var ids=sub.getId(sub.getConfValue("selects","n_tab"));
			if(ids.length==1){
				chrome.tabs.get(ids[0],function(tab){
					if(chrome.runtime.lastError){
						return;
					}
					var _pin=tab.pinned?false:true;
					chrome.tabs.update(ids[0],{pinned:_pin},function(){
						if(chrome.runtime.lastError){
							return;
						}
					});
				})
			}else{
				chrome.windows.getCurrent({populate:true},function(window){
					for(var i=0;i<window.tabs.length/*&&ids.contains(window.tabs[i].id)*/;i++){
						if(!ids.contains(window.tabs[i].id)){continue;}
						_pin=window.tabs[i].pinned?false:true;
						chrome.tabs.update(window.tabs[i].id,{pinned:_pin},function(){
							if(chrome.runtime.lastError){
								return;
							}
						});
					}
				})
				// for(var i=0;i<ids.length;i++){
				// 	chrome.tabs.update(ids[i],{pinned:true});
				// }
			}
		},
		duplicate:function(){
			var _target=sub.getConfValue("selects","n_tab"),
				ids=sub.getId(_target);
			for(var i=0;i<ids.length;i++){
				chrome.tabs.duplicate(ids[i],function(tab){
					if(sub.getConfValue("checks","n_duplicatetype")){
						chrome.tabs.update(sub.curTab.id,{highlighted:true},function(){
							if(chrome.runtime.lastError){
								return;
							}
						});
					}
				});
			}
		},
		copytabele:function(){
			var theFunction=function(){
				var theIndex=sub.getIndex(sub.getConfValue("selects","n_tab_single"))[0];
				var cpcontent=sub.getConfValue("selects","n_copytabele_content");
				chrome.tabs.query({index:theIndex,currentWindow:true},function(tabs){
					var cptarget=tabs[0];
					if(!cptarget){return;}
					var text="";
					switch(cpcontent){
						case"s_tabele_title":
							text=cptarget.title;
							break;
						case"s_tabele_url":
							text=cptarget.url;
							break;
						case"s_tabele_aslnk":
							text='<a href="'+cptarget.url+'">'+cptarget.title+'<\/a>';
							break;
					}
					clipboardWrite(text);
				})
			}
			var thepers=["clipboardWrite"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		newwin:function(){//chk
			var theType=sub.getConfValue("selects","n_wintype").substr(2),
				theIncog=sub.getConfValue("checks","n_winincog");
			chrome.windows.create({type:theType,incognito:theIncog,url:(browserType=="fx"?undefined:"chrome://newtab")});
		},
		closewin:function(){
			var theWin=sub.getConfValue("selects","n_win");
			if(theWin=="s_current"){
				chrome.windows.remove(sub.curWin.id)
			}else{
				chrome.windows.getAll({populate:true},function(windows){
					for(var i=0;i<windows.length;i++){
						if(theWin=="s_others"){
							if(windows[i].id!=sub.curWin.id){
								chrome.windows.remove(windows[i].id);
							}
						}else{
							chrome.windows.remove(windows[i].id);
						}
					}
				})
			}
		},
		max:function(){
			chrome.windows.update(sub.curWin.id,{state:(sub.curWin.state=="normal"?"maximized":"normal")},function(window){
				sub.curWin.state=window.state;
			})
		},
		min:function(){
			chrome.windows.update(sub.curWin.id,{state:"minimized"})			
		},
		full:function(){
			var t;
			if(sub.curWin.state!="fullscreen"){
				sub.cons.winstate=sub.curWin.state;
				t="fullscreen";
			}else{
				t=sub.cons.winstate;
			}
			chrome.windows.update(sub.curWin.id,{state:t},function(window){})
		},
		mergewin:function(){
			sub.cons.mergewin=sub.cons.mergewin||{lastwins:[]};
			let i=0,ii=0,tabIds=[],win=[],_win=[],
				winState=sub.getConfValue("selects","n_winstate").substr(2);
			chrome.windows.getCurrent(function(window){
				chrome.windows.getAll({populate:true,windowTypes:["normal"]},function(windows){
					for(i=0;i<windows.length;i++){
						if(windows[i].id===window.id){continue;}
						_win=[];
						for(ii=0;ii<windows[i].tabs.length;ii++){
							console.log("sdf")
							tabIds.push(windows[i].tabs[ii].id);
							_win.push(windows[i].tabs[ii].id);
						}
						win.push(_win);
					}
					sub.cons.mergewin.lastwins=(win.length>0)?win:sub.cons.mergewin.lastwins;
					if(tabIds.length>0&&windows.length>1){
						chrome.tabs.move(tabIds,{windowId:window.id,index:-1},function(){
							if(chrome.runtime.lastError){
								return;
							}
							if(winState!="normal"){
								chrome.windows.update(window.id,{state:winState})
							}
						});
					}else if(sub.cons.mergewin.lastwins.length>0){
						for(i=0;i<sub.cons.mergewin.lastwins.length;i++){
							var _temp=i;
							(function(_temp,winId){
								chrome.windows.create({tabId:sub.cons.mergewin.lastwins[_temp][0]},function(window){
									if(sub.cons.mergewin.lastwins[_temp].length>1){
										sub.cons.mergewin.lastwins[_temp].splice(0,1);
										chrome.tabs.move(sub.cons.mergewin.lastwins[_temp],{windowId:window.id,index:-1},function(){
											if(chrome.runtime.lastError){
												return;
											}
											if(_temp==sub.cons.mergewin.lastwins.length-1){
												chrome.windows.update(winId,{focused:true})
											}
										})
									}
								})
							})(i,window.id)
						}
					}
				})
			})
			return;
			chrome.windows.getLastFocused(function(window){
				chrome.windows.getAll({populate:true,windowTypes:["normal"]},function(windows){
					let i=0,ii=0,tabIds=[];
					for(i=0;i<windows.length;i++){
						console.log(windows[i].id);
						if(windows[i].id===window.id){break;}
						for(ii=0;ii<windows[i].tabs.length;ii++){
							tabIds.push(windows[i].tabs[ii].id);
						}
					}
					console.log(tabIds)
					tabIds.length>0?chrome.tabs.move(tabIds,{windowId:window.id,index:-1}):null;
				})
			})
		},
		//txt
		copytxt:function(){//chk
			if(!sub.message.selEle.txt){return;}
			var txtToCopy=sub.message.selEle.txt;
			var theFunction=function(){
				clipboardWrite(txtToCopy);
			}
			var thepers=["clipboardWrite"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		txtsearch:function(){//chk
			if(!sub.message.selEle.txt){return;}
			var engine,theURL,enTxt;
			var theEngine=sub.getConfValue("selects","n_txtengine"),
				theTarget=sub.getConfValue("selects","n_optype"),
				theCode=sub.getConfValue("selects","n_encoding"),
				theIndex=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
				thePin=sub.getConfValue("checks","n_pin");
			switch(theCode){
				case"s_unicode":
					enTxt=escape(sub.message.selEle.txt);
					break;
				case"s_uri":
					enTxt=encodeURI(sub.message.selEle.txt);
					break;
				case"s_uric":
					enTxt=encodeURIComponent(sub.message.selEle.txt);
					break;
				case"s_uricgbk":
					enTxt=GBK.URI.encodeURI(sub.message.selEle.txt);
					break;
				default:
					enTxt=sub.message.selEle.txt;
					break;
			}
			var _engine=config.general.engine.txtengine[theEngine].content;
			theURL=_engine.replace(/%s/g,enTxt);

			sub.open(theURL,theTarget,theIndex,thePin);
		},
		txtsearchclip:function(){
			console.log("txtsearchclip")
			var _engine=sub.getConfValue("selects","n_txtengine"),
				_target=sub.getConfValue("selects","n_optype"),
				_code=sub.getConfValue("selects","n_encoding"),
				_index=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
				_pin=sub.getConfValue("checks","n_pin");
			var theFunction=function(){
				clipboardRead().then(function(_str){
					let _url,_txt;
					switch(_code){
						case"s_unicode":
							_txt=escape(_str);
							break;
						case"s_uri":
							_txt=encodeURI(_str);
							break;
						case"s_uric":
							_txt=encodeURIComponent(_str);
							break;
						case"s_uricgbk":
							_txt=GBK.URI.encodeURI(_str);
							break;
						default:
							_txt=_str;
							break;
					}
					let engineConf=config.general.engine.txtengine[_engine].content;
					_url=engineConf.replace(/%s/g,_txt);
					sub.open(_url,_target,_index,_pin);
				});
			}
			var thepers=["clipboardRead"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		tts:function(){
			if(!sub.message.selEle.txt){return;}
			var theFunction=function(){
				var _text=sub.message.selEle.txt,
					_voicename=sub.getConfValue("selects","n_voicename")?sub.getConfValue("selects","n_voicename"):"native",
					_gender="female";//sub.getConfValue("selects","n_gender")?sub.getConfValue("selects","n_gender").substr(2):"female",
					_rate=sub.getConfValue("ranges","n_rate")?Number(sub.getConfValue("ranges","n_rate")):1,
					_pitch=sub.getConfValue("ranges","n_pitch")?Number(sub.getConfValue("ranges","n_pitch")):1,
					_volume=sub.getConfValue("ranges","n_volume")?Number(sub.getConfValue("ranges","n_volume")):1;
				console.log(_rate)
				chrome.tts.speak(_text,{voiceName:_voicename,gender:_gender,rate:_rate,pitch:_pitch,volume:_volume})
			}
			theFunction();

			return;
			var thepers=["tts"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		//link
		openlnk:function(){//lnk
			if(!sub.message.selEle.lnk){return;}
			var _optype=sub.getConfValue("selects","n_optype"),
				_url=sub.message.selEle.lnk,
				_position=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
				_pin=sub.getConfValue("checks","n_pin");
			sub.open(_url,_optype,_position,_pin);
		},
		bookmarklnk:function(){
			var theFunction=function(){
				var _url=sub.message.selEle.lnk?sub.message.selEle.lnk:null,
					_str=sub.message.selEle.str?sub.message.selEle.str:null,
					_notif=sub.getConfValue("checks","n_notif");
				if(!_url){return;}

				chrome.bookmarks.search({url:_url},function(nodes){
					if(nodes.length){
						chrome.bookmarks.remove(nodes[0].id);
						_notif=="s_yes"?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_bkdel")):null;
					}else{
						chrome.bookmarks.create({url:_url,title:_str});
						_notif=="s_yes"?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_bkadd")):null;
					}
				})				
			}
			var thepers=["bookmarks"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		copylnkurl:function(){
			if(!sub.message.selEle.lnk){return;}
			var lnk=sub.message.selEle.lnk;
			var theFunction=function(){
				clipboardWrite(lnk);
			}
			var thepers=["clipboardWrite"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		copylnktxt:function(){
			if(!sub.message.selEle.str){return;}
			var str=sub.message.selEle.str;
			var theFunction=function(){
				clipboardWrite(str);
			}
			var thepers=["clipboardWrite"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		copylnkaslnk:function(){
			if(!sub.message.selEle.lnk){return;}
			var html='<a href="'+sub.message.selEle.lnk+'">'+sub.message.selEle.str+'<\/a>';
			var theFunction=function(){
				clipboardWrite(html);
			}
			var thepers=["clipboardWrite"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		copylnkas:function(){
			//console.log("copylnkas")
		},
		//img
		openimg:function(){//chk
			if(!sub.message.selEle.img){return;}
			var _optype=sub.getConfValue("selects","n_optype"),
				_position=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0] ,
				_pin=sub.getConfValue("checks","n_pin"),
				_url=sub.message.selEle.img;
			sub.open(_url,_optype,_position,_pin);
		},
		saveimg:function(){
			if(!sub.message.selEle.img){return;}
			var theFunction=function(){
				var _url=sub.message.selEle.img,
					//_dlbar=sub.getConfValue("checks","n_dlbar"),
					_notif=sub.getConfValue("checks","n_notif");
				//chrome.downloads.setShelfEnabled?chrome.downloads.setShelfEnabled(_dlbar==""?true:_dlbar):null;	
				chrome.downloads.download({url:_url},function(id){
					if(!id){
						_notif?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_dnimgerr")):null;
					}else{
						_notif?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_dnimg")):null;
					}
				})
			}
			var thepers=["downloads"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		saveimgas:function(){
			if(!sub.message.selEle.img){return;}
			var theFunction=function(){
				var _url=sub.message.selEle.img,
					//_dlbar=sub.getConfValue("checks","n_dlbar"),
					_notif=sub.getConfValue("checks","n_notif");
				//chrome.downloads.setShelfEnabled?chrome.downloads.setShelfEnabled(_dlbar==""?true:_dlbar):null;
				//console.log(_url)
				chrome.downloads.download({url:_url,saveAs:true},
					function(id){
						if(!id){
							_notif?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_dnimgerr")):null;
						}else{
							_notif?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_dnimg")):null;
						}
				})				
			}
			var thepers=["downloads"/*,"downloads.shelf"*/];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		copyimgurl:function(){
			if(!sub.message.selEle.img){return;}
			var imgUrl=sub.message.selEle.img;
			var theFunction=function(){
				clipboardWrite(imgUrl);
			}

			var thepers=["clipboardWrite"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		copyimg:function(){
			if(!sub.message.selEle.img){return;}
			if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
				execScript(sub.curTab.id,{files:["js/inject/copyimg.js"],allFrames:true});
			}
		},
		imgsearch:function(){
			if(!sub.message.selEle.img){return;}
			var engine,theURL,enCoding,enURL;
			var _optype=sub.getConfValue("selects","n_optype"),
				_position=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0] ,
				_pin=sub.getConfValue("checks","n_pin"),
				_code=sub.getConfValue("selects","n_encoding"),
				_url=sub.getConfValue("selects","n_imgengine");

			switch(_code){
				case"s_unicode":
					enURL=escape(sub.message.selEle.img);
					break;
				case"s_uri":
					enURL=encodeURI(sub.message.selEle.img);
					break;
				case"s_uric":
					enURL=encodeURIComponent(sub.message.selEle.img);
					break;
				case"s_uricgbk":
					enURL=GBK.URI.encodeURI(sub.message.selEle.img);
					break;
				default:
					enURL=sub.message.selEle.img;
					break;
			}
			_url=config.general.engine.imgengine[_url].content;
			_url=_url.replace(/%s/g,enURL);
			sub.open(_url,_optype,_position,_pin);
		},
		crpages:function(){
			var theURL="",
				theTarget=sub.getConfValue("selects","n_optype"),
				_url=sub.getConfValue("selects","n_crpages"),
				theIndex=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0],
				thePin=sub.getConfValue("checks","n_pin");
			switch(_url){
				case"s_cr_set":
					theURL="chrome://settings";
					break;
				case"s_cr_ext":
					theURL="chrome://extensions";
					break;
				case"s_cr_history":
					theURL="chrome://history";
					break;
				case"s_cr_app":
					theURL="chrome://apps";
					break;
				case"s_cr_bookmark":
					theURL="chrome://bookmarks";
					break;
				case"s_cr_dl":
					theURL="chrome://downloads";
					break;
				case"s_cr_flag":
					theURL="chrome://flags";
					break;
				case"s_cr_about":
					theURL="chrome://about";
					break;
			}
			sub.open(theURL,theTarget,theIndex,thePin);	
		},
		restart:function(){
			chrome.tabs.create({url:"chrome://restart/",active:false})
		},
		exit:function(){
			chrome.tabs.create({url:"chrome://quit/",active:false})
		},
		optionspage:function(){
			var theTarget="s_new",
				//theURL="chrome-extension://"+chrome.runtime.id+"/html/options.html",
				theURL=chrome.runtime.getURL("/html/options.html");
				theIndex=false,
				thePin=false;
			sub.open(theURL,theTarget,theIndex,thePin);
		},
		reloadext:function(){
			chrome.runtime.reload();
		},
		closeapps:function(){
			if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
				execScript(sub.curTab.id,{
					func:function(){
						var eles=document.querySelectorAll("smartup.su_apps");
						for(var i=0;i<eles.length;i++){
							(function(ele){
								ele.style.cssText+="transition:all .4s ease-in-out;opacity:0;top:0;";
								window.setTimeout(function(){ele.remove();},500);
							})(eles[i]);
						}
					}
				});
			}
		},
		dldir:function(){
			var theFunction=function(){
				chrome.downloads.showDefaultFolder();
			}
			var thepers=["downloads"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		capture:function(){
			chrome.tabs.captureVisibleTab({format:"png"},function(dataURL){
				chrome.tabs.create({url:dataURL})
			})
		},
		bookmark:function(){
			var theFunction=function(){
				var ids=sub.getId(sub.getConfValue("selects","n_tab"));
				var _notif=sub.getConfValue("checks","n_notif"),
					_close=sub.getConfValue("checks","n_closetab");
				for(var i=0;i<ids.length;i++){
					chrome.tabs.get(ids[i],function(tab){
						if(chrome.runtime.lastError){
							return;
						}
						chrome.bookmarks.search({url:tab.url},function(nodes){
							if(nodes.length){
								chrome.bookmarks.remove(nodes[0].id,function(){
									_notif?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_bkdel")):null;
									_close?chrome.tabs.remove(tab.id):null;
								});
							}else{
								chrome.bookmarks.create({url:tab.url,title:tab.title},function(bk){
									_notif?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_bkadd")):null;
									_close?chrome.tabs.remove(tab.id):null;
								});
							}
						})
					})
				}			
			}
			var thepers=["bookmarks"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		script:function(){
			console.warn("smartUp MV3: arbitrary custom script execution is not supported.");
			sub.showNotif("basic",sub.getI18n("ext_name"),"Manifest V3 does not allow executing arbitrary custom script strings.");
		},
		source:function(){
			var theTarget=sub.getConfValue("selects","n_optype"),
				theURL="view-source:"+sub.curTab.url,
				theIndex=sub.getIndex(sub.getConfValue("selects","n_position"),"new")[0];
				thePin=sub.getConfValue("checks","n_pin");
			sub.open(theURL,theTarget,theIndex,thePin);
		},
		zoom:function(){
			if(!chrome.tabs.setZoom){
				sub.cons.zoom=sub.getConfValue("selects","n_zoom");
				saveSessionState("_su_zoom",sub.cons.zoom);
				if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
					execScript(sub.curTab.id,{files:["js/inject/zoom.js"]});
				}
			}else{
				var factorDefault=1;
				console.log(sub.getConfData("checks","c_factor"));
				var _confData=sub.getConfData("checks","c_factor");
				var factorCus=_confData.value?(_confData.valueOption=="cl_factorcustom"?parseInt(_confData.valueSetting)/100:false):false,
					factorLoaded=_confData.value?(_confData.valueOption=="cl_factorloaded"?true:false):false;
				if(factorLoaded){
					factorDefault=sub.temp.zoom[sub.curTab.id];
				}else{
					factorDefault=factorCus?factorCus:1;
				}
				console.log(factorDefault);

				var zoomRange=[25,33,50,67,75,80,90,100,110,125,150,175,200,250,300,400,500];

				switch(sub.theConf.selects[0].value){
					case"s_in":
						chrome.tabs.getZoom(function(zoom){
							zoom=parseFloat(zoom.toFixed(2));
							for(var i=zoomRange.length-1;i>=0;i--){
								if(zoom>=parseFloat((zoomRange[i]/100).toFixed(2))){
									zoom=parseFloat((zoomRange[(i==zoomRange.length-1?0:i+1)]/100).toFixed(2));
									zoom=zoom<factorDefault?factorDefault:zoom;
									chrome.tabs.setZoom(zoom);
									break;
								}
							}
						})
						break;
					case"s_out":
						chrome.tabs.getZoom(function(zoom){
							zoom=parseFloat(zoom.toFixed(2));
							for(var i=0;i<zoomRange.length;i++){
								if(zoom<parseFloat((zoomRange[i]/100).toFixed(2))){
									zoom=parseFloat((zoomRange[(i==0?0:i-2)]/100).toFixed(2));
									zoom=zoom<factorDefault?zoom:factorDefault;
									chrome.tabs.setZoom(zoom);
									break;
								}
							}
						})
						break;
					case"s_reset":
						chrome.tabs.setZoom(factorDefault);
						break;
				}	
			}
		},
		savepage:function(){
			var theFunction=function(){
				var ids=sub.getId(sub.getConfValue("selects","n_tab"));
				var _close=sub.getConfValue("checks","n_closetab"),
					_dlbar=sub.getConfValue("checks","n_dlbar"),
					_notif=sub.getConfValue("checks","n_notif");
				for(var i=0;i<ids.length;i++){
					chrome.tabs.get(ids[i],function(tab){
						if(chrome.runtime.lastError){
							return;
						}
						chrome.pageCapture.saveAsMHTML({tabId:tab.id},function(data){
							if(!data){return;}
							blobToDataUrl(data).then(function(url){
								if(chrome.downloads.setUiOptions){
									chrome.downloads.setUiOptions({enabled:_dlbar});
								}else if(chrome.downloads.setShelfEnabled){
									chrome.downloads.setShelfEnabled(_dlbar);
								}
								chrome.downloads.download({url:url,filename:tab.title+".mhtml"},function(dlid){
									if(_close&&dlid){
										chrome.tabs.remove(tab.id);
									}
									if(_notif&&dlid){
										sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_con_dlok"))
									}
								})
							}).catch(function(){});
						})
					})
				}				
			}
			var thepers=["pageCapture","downloads"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		mail:function(){
			var urls=[],titles=[];
			var _mail=sub.getConfValue("selects","n_mail"),
				_domain=sub.getConfValue("texts","n_mail_domain"),
				_prefix=sub.getConfValue("texts","n_mail_prefix"),
				_index=sub.getIndex(sub.getConfValue("selects","n_tab"));
			console.log(_index)
			var _sub=_prefix,
				_body="";
			for(var i=0;i<_index.length;i++){
				urls.push(sub.curWin.tabs[_index[i]].url);
				titles.push(sub.curWin.tabs[_index[i]].title);
			}
			titles.length==1?_sub+=titles[0]:_sub+=titles.length+" "+"pages";
			for(var i=0;i<titles.length;i++){
				_body+=titles[i]+" - "+encodeURIComponent(urls[i])+"        ";
			}

			if(_mail=="s_defaultmail"){
				chrome.tabs.update(sub.curTab.id,{url:"mailto:?subject="+_sub+'&body='+_body},function(){
					if(chrome.runtime.lastError){
						return;
					}
				});
			}else{
				chrome.tabs.create({url:"https://mail.google.com"+(_mail=="s_gmailapps"?"/a/"+_domain:"")+"/mail/?view=cm&fs=1&tf=1&su="+_sub+'&body='+_body})
			}
		},
		print:function(){
			if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
				execScript(sub.curTab.id,{func:function(){window.print();}});
			}
		},

		zoom_dep:function(){
			for(var i=0;i<(sub.theConf.selects?sub.theConf.selects.length:0);i++){
				if(sub.theConf.selects[i].type=="n_zoom"){
					sub.cons.zoom=sub.theConf.selects[i].value;
				}
			}
			saveSessionState("_su_zoom",sub.cons.zoom);
			if(sub.curTab&&sub.isInjectable(sub.curTab.url)){
				execScript(sub.curTab.id,{files:["js/inject/zoom.js"]});
			}
		},
		mute:function(){
			var ids=[];
			var _mute=sub.getConfValue("selects","n_mute");
			if(_mute=="s_audible"){
				chrome.windows.getAll({populate:true},function(windows){
					for(var i=0;i<windows.length;i++){
						chrome.tabs.query({audible:true,windowId:windows[i].id},function(tabs){
							for(var i=0;i<tabs.length;i++){
								ids.push(tabs[i].id);
								var _audio=tabs[i].mutedInfo.muted?false:true;
								chrome.tabs.update(tabs[i].id,{muted:_audio},function(){
									if(chrome.runtime.lastError){
										return;
									}
								});
							}
						})
					}
				})
			}else{
				ids=sub.getId(_mute);
				if(ids.length==1){
					chrome.tabs.get(ids[0],function(tab){
						if(chrome.runtime.lastError){
							return;
						}
						_mute=tab.mutedInfo.muted?false:true;
						chrome.tabs.update(ids[0],{muted:_mute},function(){
							if(chrome.runtime.lastError){
								return;
							}
						});
					})
				}else{
					chrome.windows.getCurrent({populate:true},function(window){
						for(var i=0;i<window.tabs.length/*&&ids.contains(window.tabs[i].id)*/;i++){
							if(!ids.contains(window.tabs[i].id)){continue;}
							_mute=window.tabs[i].mutedInfo.muted?false:true;
							chrome.tabs.update(window.tabs[i].id,{muted:_mute},function(){
								if(chrome.runtime.lastError){
									return;
								}
							});
						}
					})
				}
			}

			//var ids=sub.getId(sub.getConfValue("selects","n_tab"));
			// if(ids.length==1){
			// 	chrome.tabs.get(ids[0],function(tab){
			// 		_mute=tab.mutedInfo.muted?false:true;
			// 		chrome.tabs.update(ids[0],{muted:_mute});
			// 	})
			// }else{
			// 	chrome.windows.getCurrent({populate:true},function(window){
			// 		for(var i=0;i<window.tabs.length/*&&ids.contains(window.tabs[i].id)*/;i++){
			// 			if(!ids.contains(window.tabs[i].id)){continue;}
			// 			_mute=window.tabs[i].mutedInfo.muted?false:true;
			// 			chrome.tabs.update(window.tabs[i].id,{muted:_mute});
			// 		}
			// 	})
			// }
		},
		snap:function(){
			// chrome.windows.update(sub.curWin.id,{state:(sub.curWin.state=="normal"?"maximized":"normal")},function(window){
			// 	sub.curWin.state=window.state;
			// })

			if(sub.cons.snapstate){
				chrome.windows.update(sub.curWin.id,{
					height:sub.cons.snapstate.height,
					width:sub.cons.snapstate.width,
					top:sub.cons.snapstate.top,
					left:sub.cons.snapstate.left,
					state:sub.cons.snapstate.winstate
				},function(){
					delete sub.cons.snapstate;
				})
				return;
			}

			var _snap=sub.getConfValue("selects","n_snap"),
				_height=screen.availHeight;
			var _width=screen.availWidth/2;
			chrome.windows.getCurrent(function(window){
				sub.cons.snapstate={
					snap:true,
					height:window.height,
					width:window.width,
					left:window.left,
					top:window.top,
					winstate:window.state
				}

				chrome.windows.update(window.id,{
					height:_height,
					width:_width,
					top:0,
					left:(_snap=="s_left"?0:_width)
				})
			})
		},
		set_bk:function(){
			let theFunction=function(){
				chrome.browserSettings.openBookmarksInNewTabs.get({}).then(function(result){
					if(result){
						console.log(result);
						chrome.browserSettings.openBookmarksInNewTabs.set({value:!result.value});
					}
				})
			}
			var thepers=["browserSettings"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		set_search:function(){
			let theFunction=function(){
				chrome.browserSettings.openSearchResultsInNewTabs.get({}).then(function(result){
					if(result){
						console.log(result);
						chrome.browserSettings.openSearchResultsInNewTabs.set({value:!result.value});
					}
				})
			}
			var thepers=["browserSettings"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		readermode:function(){
			if(sub.curTab.isArticle&&chrome.tabs.toggleReaderMode){
				chrome.tabs.toggleReaderMode();
			}
		},

		//mini apps
		shorturl:function(){
			var _appname="shorturl";
			sub.initAppconf(_appname);
			sub.insertTest(_appname);
		},
		notepad:function(){
			var _appname="notepad";
			sub.initAppconf(_appname);
			sub.insertTest(_appname);
		},
		magnet:function(){
			console.log(sub.message.selEle);
			var _appname="magnet";
			sub.initAppconf(_appname);
			var _obj={};
			_obj.seltxt=sub.message.selEle?sub.message.selEle.txt:"";
			_obj.drawtype=sub.message.drawType;
			sub.cons[_appname]=_obj;
			sub.insertTest(_appname);
		},
		tbkjx:function(){
			var _appname="tbkjx";
			sub.initAppconf(_appname);
			sub.insertTest(_appname);
		},
		homepage:function(){
			var theFunction=function(){
				var _appname="homepage";
				sub.initAppconf(_appname);
				chrome.topSites.get(function(sites){
					let _obj={};
						_obj.sites=sites;
						_obj.listId=getMeta("homepageListId");
					sub.cons[_appname]=_obj;
					sub.insertTest(_appname);
				});
			}
			var thepers=["topSites"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);		
		},
		autoreload:function(){
			var _appname="autoreload";
			sub.insertTest(_appname);
		},
		convertcase:function(){
			var _appname="convertcase";
			sub.insertTest(_appname);
		},
		pxmovie:function(){
			var _appname="pxmovie";
			sub.insertTest(_appname);
		},
		lottery:function(){
			var _appname="lottery";
			sub.insertTest(_appname);
		},
		speaker:function(){
			var theFunction=function(){
				var _appname="speaker";
				sub.initAppconf(_appname);
				var _obj={}
				chrome.tts.getVoices(function(voice){
					var _voicename=[];
					for(var i=0;i<voice.length;i++){
						if(voice[i].voiceName=="native"){
							_voicename.splice(0,0,voice[i].voiceName);
						}else{
							_voicename.push(voice[i].voiceName)
						}
					}
					_obj.voicename=_voicename;
					_obj.seltxt=sub.message.selEle?sub.message.selEle.txt:"";
					sub.cons[_appname]=_obj;
					sub.insertTest(_appname);
				})
			}
			theFunction();
			return;
			var thepers=["tts"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		jslist:function(call_appslist){
			var _appname="jslist";
			sub.initAppconf(_appname);
			var _obj={};
			// var jsnames=[];
			// for(var i=0;i<config.general.script.script.length;i++){
			// 	jsnames.push(config.general.script.script[i].name);
			// }
			// _obj.js=jsnames;
			_obj.js=config.general.script.script;
			sub.cons[_appname]=_obj;
			sub.insertTest(_appname);
		},
		tablist:function(call_appslist){
			var _appname="tablist";
			sub.initAppconf(_appname);
			var _obj={}
			chrome.tabs.query({currentWindow:true},function(tabs){
				_obj.list=tabs;
				_obj.curtab=sub.curTab;
				sub.cons[_appname]=_obj;
				sub.insertTest(_appname);
			})
		},
		recentbk:function(call_appslist){
			var theFunction=function(){
				var _appname="recentbk";
				sub.initAppconf(_appname);
				var _obj={}
				chrome.bookmarks.getRecent(parseInt(config.apps[_appname].n_num),function(bkArray){
					_obj.bk=bkArray;
					sub.cons[_appname]=_obj;
					sub.insertTest(_appname);	
				})
			}
			var thepers=["bookmarks"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		recentht:function(call_appslist){
			var theFunction=function(){
				var _appname="recentht";
				sub.initAppconf(_appname);
				var _obj={}
				chrome.history.search({text:"",maxResults:parseInt(config.apps[_appname].n_num)},function(items){
					_obj.ht=items;
					sub.cons[_appname]=_obj;
					sub.insertTest(_appname);
				})
			}
			var thepers=["history"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		recentclosed:function(call_appslist){
			var theFunction=function(){
				var _appname="recentclosed";
				sub.initAppconf(_appname);
				var _obj={}
				chrome.sessions.getRecentlyClosed({maxResults:parseInt(config.apps[_appname].n_num)},function(items){
					_obj.tabs=items;
					sub.cons[_appname]=_obj;
					sub.insertTest(_appname);
				})
			}
			var thepers=["sessions"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		synced:function(){
			var theFunction=function(){
				var _appname="synced";
				sub.initAppconf(_appname);
				var _obj={};
					_obj.sync=[];
				chrome.sessions.getDevices(function(items){
					_obj.sync=items;
					sub.cons[_appname]=_obj;
					sub.insertTest(_appname);
				})
			}
			var thepers=["sessions"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		appslist:function(){
			return;
		},
		base64:function(){
			var _appname="base64";
			sub.initAppconf(_appname);
			//var _obj={};
			//_obj.tabs=items;
			//sub.cons[_appname]=_obj;
			sub.insertTest(_appname);
		},
		qr:function(){
			console.log(sub.message.selEle)
			var _appname="qr";
			sub.initAppconf(_appname);
			var _obj={};
			_obj.seltxt=sub.message.selEle?sub.message.selEle.txt:"";
			_obj.sellnk=sub.message.selEle?sub.message.selEle.lnk:"";
			_obj.drawtype=sub.message.drawType;
			sub.cons[_appname]=_obj;
			sub.insertTest(_appname);
		},
		savepdf:function(){
			// chrome.tabs.saveAsPDF({});
			// return
			let _appname="savepdf";
			sub.insertTest(_appname);
		},
		numc:function(){
			var _appname="numc";
			sub.initAppconf(_appname);
			sub.insertTest(_appname);
		},
		random:function(){
			var _appname="random";
			sub.insertTest(_appname);
		},
		rss:function(){
			var _appname="rss";
			sub.initAppconf(_appname);
			var _obj={}
			sub.insertTest(_appname);
		},
		extmgm:function(){
			var theFunction=function(){
				var _appname="extmgm";
				sub.initAppconf(_appname);
				var _obj={};
					_obj.ext_enabled=[];
					_obj.ext_disabled=[];
					_obj.extLast=[];
					_obj.extID=sub.extID;

				if(!config.apps.extmgm.exts){
					let _newExts=[
						{
							gpname:chrome.i18n.getMessage("extmgm_defaultgroup"),
							id:[]
						}
					];
					chrome.management.getAll(function(exts){
						for(var i=0;i<exts.length;i++){
							if(exts[i].enabled){
								_newExts[0].id.push(exts[i].id);
							}
						}
						config.apps.extmgm.exts=_newExts;
						sub.insertTest(_appname);					
					})
				}else{
					sub.insertTest(_appname);
				}

				chrome.management.getAll(function(exts){
					let getBase64=async function(url){
						if(!url){return "";}
						try{
							var resp=await fetch(url);
							var blob=await resp.blob();
							return await blobToDataUrl(blob);
						}catch(e){
							return "";
						}
					};
					for(var i=0;i<exts.length;i++){
						exts[i].iconBase64="";
						(function(idx){
							var iconUrl=exts[idx].icons&&exts[idx].icons.length?exts[idx].icons[exts[idx].icons.length-1].url:"";
							getBase64(iconUrl).then(function(data){
								exts[idx].iconBase64=data;
							});
						})(i);
						if(exts[i].enabled){
							if(exts[i].id!=sub.extID){
								_obj.extLast.push(exts[i].id);
							}
						}
					}
					_obj.exts=exts;
					sub.cons[_appname]=_obj;
				})
			}
			var thepers=["management"];
			var theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		dllink:function(){
			let theFunction=function(){
				var _url=sub.message.selEle.lnk,
					_dialog=sub.getConfValue("checks","n_dialog");
				chrome.downloads.download({url:_url,saveAs:_dialog},function(id){
					if(!id){
						_notif?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_dlok")):null;
					}else{
						_notif?sub.showNotif("basic",sub.getI18n("notif_title"),sub.getI18n("notif_dlerr")):null;
					}
				})
			}
			let thepers=["downloads"];
			let theorgs;
			sub.checkPermission(thepers,theorgs,theFunction);
		},
		apps_saveconf:function(message,sendResponse){
			//console.log(message)
			config.apps[message.apptype]=message.config;
			sub.saveConf();
			// (!config.general.settings.appnotif)?null:sub.showNotif("basic",sub.getI18n("notif_title_appsave"),sub.getI18n("notif_con_appsave"));
			sendResponse({type:message.apptype,value:sub.getI18n("notif_con_appsave")})
		}
	},
	open:function(url,target,position,pin,flag){
		chrome.windows.getAll(function(windows){console.log(windows.length)})
		console.log("url:"+url+"\ntarget:"+target+"\nindex:"+position+"\npin:"+pin+"\nflag:"+flag);
		var fixURL=function(url){
			//if()
			var fixstrs=["http://","https://","ftp://","chrome://","extension://","chrome-extension://","view-source:chrome-extension://","view-source:","moz-extension://","ms-browser-extension://","about:","file:///"];
			var theFlag=false;
			for(var i=0;i<fixstrs.length;i++){
				if(url.indexOf(fixstrs[i])==0){
					theFlag=true;
					break;
				}
			}
			if(!theFlag){
				return "http://"+url;
			}else{
				return url;
			}
		}
		//if(!url){return;}
		if(!url){
			if(flag=="newtab"){}else{return;}
		}else{
			url=fixURL(url)
		}
		if(!url){url=browserType=="fx"?undefined:"chrome://newtab"}
		//if(!url){/*return;*/}else{url=fixURL(url)}
		var theTarget=target,
			theURL=url,
			thePos=position,
			thePin=pin;
		if(theTarget=="s_current"){
			chrome.tabs.update({url:theURL,pinned:thePin});
			return;
		}else if(theTarget=="s_currentwin"){
			chrome.tabs.remove(sub.curTab.id);
			chrome.tabs.create({url:theURL,index:sub.curTab.index});
			return;
		}else if(theTarget=="s_win"){
			//fix fx unsupport focused
			var _obj=browserType=="fx"?{url:theURL}:{url:theURL,focused:true};
			chrome.windows.create(_obj,function(window){
				console.log(thePin)
				chrome.tabs.update(window.tabs[0].id,{pinned:thePin});
			})
			return
		}else if(theTarget=="s_winback"){
			//fix fx unsupport focused
			var _obj=browserType=="fx"?{url:theURL}:{url:theURL,focused:true};
			chrome.windows.create(_obj,function(window){
				chrome.tabs.update(window.tabs[0].id,{pinned:thePin});
			})
			return
		}else if(theTarget=="s_incog"){
			chrome.windows.getAll(function(windows){
				var _flag=false;
				for(var i=0;i<windows.length;i++){
					console.log(windows)
					if(windows[i].incognito/*||i==windows.length-1*/){
						_flag=windows[i].id;
						break;
					}
				}
				console.log(_flag)
				if(_flag===0||_flag){
					chrome.windows.update(_flag,{focused:true});
					chrome.tabs.create({windowId:_flag,url:theURL,active:theTarget=="s_back"?false:true,index:thePos,pinned:thePin})
				}else{
					chrome.windows.create({url:theURL||flag=="newtab"?theURL:"",incognito:true},function(window){
						if(!window){return;}
						chrome.tabs.update(window.tabs[0].id,{pinned:thePin});
					})
				}
			})
			return;
		}
		let createProperties={};
			createProperties={
				active:theTarget=="s_back"?false:true,
				pinned:thePin,
				index:thePos,
				url:theURL
			}
		if(!theURL){delete createProperties.url}
		if(!(thePos||thePos===0)){delete createProperties.index}
		console.log(createProperties)
		chrome.tabs.create(createProperties);

		//(thePos||thePos===0)?chrome.tabs.create({url:theURL,active:theTarget=="s_back"?false:true,index:thePos,pinned:thePin}):chrome.tabs.create({url:theURL,active:theTarget=="s_back"?false:true,pinned:thePin})
	},
	initpers:function(){
		if(!chrome.permissions){console.log("chrome.permissions cant work.");return;}
		sub.cons.permissions=null;
		sub.cons.origins=null;
		chrome.permissions.contains({permissions:["clipboardWrite"]},function(result){
			sub.cons.per_write=result;
		})
		chrome.permissions.getAll(function(pers){
			sub.cons.permissions=pers.permissions;
			sub.cons.origins=pers.origins;
		});
	},
	saveConf:function(noInit,sendResponse){
		console.log("save");
		console.log(config);
		let _isSync;
		if(config.general.sync.autosync&&chrome.storage.sync){
			_isSync=true;
		}else{
			_isSync=false;
		}
		_isSync?setMeta("sync","true"):setMeta("sync","false");
		if(_isSync){
			chrome.storage.sync.clear(function(){
				chrome.storage.sync.set(config,function(){
					if(chrome.runtime.lastError){
						sub.showNotif("basic",sub.getI18n("notif_title_conferr"),sub.getI18n("msg_conferr0")+"\n"+chrome.runtime.lastError.message+"\n"+sub.getI18n("msg_conferr1"));
						sub.cons.lastErr=chrome.runtime.lastError.message;
						chrome.storage.sync.set(sub.cons.lastConf,function(){
							loadConfig();
							safeSendRuntimeMessage({type:"confErr",lastErr:sub.cons.lastErr});
							if(typeof sendResponse==="function"){sendResponse({ok:false,lastErr:sub.cons.lastErr});}
						});
					}else{
						loadConfig();
						safeSendRuntimeMessage({type:"confOK"});
						if(typeof sendResponse==="function"){sendResponse({ok:true});}
					}
				})
			})
		}else{
			chrome.storage.local.get(function(items){
				let _obj={};
					_obj.config=config;
					_obj.localConfig=items.localConfig;
					_obj._su_meta=swMeta;
				chrome.storage.local.clear(function(){
					chrome.storage.local.set(_obj,function(){
						loadConfig();
						safeSendRuntimeMessage({type:"confOK"});
						if(typeof sendResponse==="function"){sendResponse({ok:true});}
					})
				})
			})
		}
		//_isSync?localStorage.setItem("sync","true"):localStorage.setItem("sync","false");
	},
	reset:function(){

	},
	setBackup:function(ver){
		console.log(ver);
		var dbname="backup";
		var request = indexedDB.open(dbname, 1);
		request.onupgradeneeded = function(e){
		    db = e.target.result;
		    db.createObjectStore("config",{keyPath:"id"})
		};
		request.onsuccess=function(e){
		    db=e.target.result;
		    var dbobj=db.transaction(["config"], "readwrite").objectStore("config");
		    var dbadd=dbobj.put({config:config,id:config.version});
		    dbadd.onsuccess=function(e){
		    	sub.upgrade["_"+ver](ver!=defaultConf.version?true:false);	
		    }
		}
	},
	getBackup:function(id,saveas){
		var dbname="backup";
		var request = indexedDB.open(dbname, 1);
		request.onsuccess=function(e){
		    db=e.target.result;
		    var dbobj=db.transaction(["config"], "readwrite").objectStore("config");
		    var dbget=dbobj.get(id);
            dbget.onsuccess=function(e){
            	if(e.target.result){
            		_conf=e.target.result.config;
					console.log(_conf);
					if(saveas){
						saveAs();
					}
            	}
            }
		}
	},
	upgrade:{
		up:function(){
			console.log("upgrade_up")
			if(!(config.version<defaultConf.version)){return;}
			if(config.version<1.1){
				sub.upgrade.f1to1_1();
			}
			else if(config.version<1.3){
				sub.upgrade.f1_1to1_3();
			}
			else if(config.version<1.4){
				sub.upgrade.f1_3to1_4();
			}
			else if(config.version<1.5){
				sub.upgrade.f1_4to1_5();
			}
			else if(config.version<1.6){
				sub.upgrade.f1_5to1_6();
			}
			else if(config.version<2){
				sub.upgrade.f1_6to2_0();
			}
			else if(config.version<2.2){
				sub.upgrade.f2_0to2_2();
			}
			else if(config.version<2.3){
				sub.upgrade.f2_2to2_3();
			}
			else if(config.version<2.4){
				sub.upgrade.f2_3to2_4();
			}
			else if(config.version<2.41){
				sub.upgrade.f2_4to2_41();
			}
			else if(config.version<2.5){
				sub.upgrade.f2_41to2_5();
			}
			else if(config.version<2.6){
				sub.upgrade.f2_5to2_6();
			}
			else if(config.version<2.7){
				sub.upgrade.f2_6to2_7();
			}
			else if(config.version<2.8){
				sub.upgrade.f2_7to2_8();
			}
			else if(config.version<2.9){
				console.log("29")
				sub.upgrade.f2_8to2_9();
			}

			else if(config.version<30){
				console.log("30")
				sub.upgrade.f29tof30();
			}
			else if(config.version<31){
				sub.setBackup("31");
			}
			else if(config.version<32){
				sub.setBackup("32");
			}
			else if(config.version<33){
				sub.setBackup("33");
			}
			else if(config.version<34){
				sub.setBackup("34");
			}
			else if(config.version<35){
				sub.setBackup("35");
			}
			else if(config.version<36){
				sub.setBackup("36");
			}
			else if(config.version<37){
				sub.setBackup("37");
			}
			else if(config.version<38){
				sub.setBackup("38");
			}
			else if(config.version<39){
				sub.setBackup("39");
			}
			else if(config.version<40){
				sub.setBackup("40");
			}
			else if(config.version<41){
				sub.setBackup("41");
			}
			else if(config.version<42){
				sub.setBackup("42");
			}
			else if(config.version<43){
				sub.setBackup("43");
			}
			else if(config.version<44){
				sub.setBackup("44");
			}
			else if(config.version<45){
				sub.setBackup("45")
			}
			else if(config.version<46){
				sub.setBackup("46");
			}
		},
		_46:function(){
			config.version=46;
			sub.saveConf(true);
		},
		_45:function(){
			config.touch={};
			config.touch=defaultConf.touch;
			config.version=45;
			sub.saveConf(true);
		},
		_44:function(){
			let _type=["mges","wges","rges","pop","icon","ctm"],i=0,ii=0;
			for(i=0;i<_type.length;i++){
				for(ii=0;ii<config[_type[i]].actions.length;ii++){
					if(config[_type[i]].actions[ii].name=="close"){
						if(!config[_type[i]].actions[ii].checks){
							config[_type[i]].actions[ii].checks=[];
						}
						config[_type[i]].actions[ii].checks.push({type:"n_closePin",value:false});
						config[_type[i]].actions[ii].checks.push({type:"n_closeConfirm",value:false})
					}
				}
			}
			config.version=44;
			sub.saveConf(true);	
		},
		_43:function(){
			config.general.settings.timeoutvalue=config.general.settings.timeoutvalue*1000;
			let _array=["allaction","direct","line","note","tip"];
			let _type=["mges","drg"];
			for(var i=0;i<_type.length;i++){
				for(var ii=0;ii<_array.length;ii++){
					if(config[_type[i]].ui[_array[ii]]&&config[_type[i]].ui[_array[ii]].opacity){
						config[_type[i]].ui[_array[ii]].opacity=config[_type[i]].ui[_array[ii]].opacity*100;
					}
				}
			}

			config.version=43;
			sub.saveConf(true);
		},
		_42:function(){
			if(config.drg.settings.draggable===undefined){
				config.drg.settings.draggable=true;
			}
			if(config.sdrg.settings.draggable===undefined){
				config.sdrg.settings.draggable=true;
			}
			config.version=42;
			sub.saveConf(true);
		},
		_41:function(){
			config.version=41;
			sub.saveConf(true);
		},
		_40:function(){
			var _obj=[config.mges.actions,config.pop.actions,config.icon.actions,config.ctm.actions];
			for(var j=0;j<_obj.length;j++){
				for(var i=0;i<_obj[j].length;i++){
					if(_obj[j][i].name=="openclip"){
						_obj[j][i].selects.push({type:"n_position",value:"s_default"})
					}
					if(_obj[j][i].name=="duplicate"){
						_obj[j][i].selects=[{type:"n_tab",value:"s_current"}]
					}
					if(_obj[j][i].tip){
						delete _obj[j][i].tip;
					}
				}			
			}
			if(config.wges.settings){delete config.wges.settings}
			if(config.rges.settings){delete config.rges.settings}
			config.version=40;
			sub.saveConf(true);
		},
		_39:function(){
			config.drg.settings.drgtobox=true;
			config.sdrg.settings.drgtobox=true;
			config.version=39;
			sub.saveConf(true);
		},
		_38:function(){
			if(config.mges.settings.model!=2){
				config.mges.settings.model=4;
			}
			if(!config.apps){
				config.apps={appslist:{n_closebox:true}};
			}

			config.version=38;
			sub.saveConf(true);
		},
		_37:function(){
			config.mges.actions=config.mges.mges;
			delete config.mges.mges;

			config.pop=defaultConf.pop;
			config.icon=defaultConf.icon;
			config.ctm=defaultConf.ctm;
			delete config.general.settings.icon;

			config.version=37;
			sub.saveConf(true);
		},
		_36:function(){
			if(config.apps){
				if(config.apps.rss){
					config.apps.rss.n_pin=(config.apps.rss.n_pin=="s_unpin")?false:true;
				}
				if(config.apps.recentht){
					config.apps.recentht.n_pin=(config.apps.recentht.n_pin=="s_unpin")?false:true;
				}
				if(config.apps.recentbk){
					config.apps.recentbk.n_pin=(config.apps.recentbk.n_pin=="s_unpin")?false:true;
				}				
			}

			config.version=36;
			sub.saveConf(true);
		},
		_35:function(){
			config.rges=defaultConf.rges;
			config.wges=defaultConf.wges;

			config.version=35;
			sub.saveConf(true);
		},
		_34:function(){
			config.general.sync.autosync=true;
			setMeta("first","true");
			chrome.storage.local.get(function(items){
				if(items&items.apps){
					items.local={};
					items.local.apps=items.apps;
					delete items.apps;
				}
			})

			for(var i=0;i<config.mges.mges.length;i++){
				if(config.mges.mges[i].name=="newtab"){
					for(var ii=0;ii<config.mges.mges[i].selects.length;ii++){
						if(config.mges.mges[i].selects[ii].type=="n_optype"){
							config.mges.mges[i].selects[ii].value="s_new";
						}
					}
				}
			}

			config.version=34;
			sub.saveConf(true);
		},
		_33:function(){
			config.general.sync.autosync=true;
			setMeta("first","true");
			chrome.storage.local.get(function(items){
				if(items&items.apps){
					items.local={};
					items.local.apps=items.apps;
					delete items.apps;
				}
			})

			config.version=33;
			sub.saveConf(true);
		},
		_32:function(){
			console.log("32");
			var acname0=["mges","drg","sdrg"],
				acname1=["mges","tdrg","ldrg","idrg","tsdrg","lsdrg","isdrg"];
			// var _fn=function(types){
			// 	for(var j=0;j<_obj.selects.length;j++){
			// 		if(types.contains(_obj.selects[j].type)){
			// 			_obj.checks.push({type:_obj.selects[j].type,value:(_obj.selects[j].value=="s_yes"?true:false)});
			// 		}
			// 	}
			// }
			for(var i=0;i<acname0.length;i++){
				for(var ii=0;ii<acname1.length;ii++){
					for(var iii=0;config[acname0[i]][acname1[ii]]&&iii<config[acname0[i]][acname1[ii]].length;iii++){
						var _obj=config[acname0[i]][acname1[ii]][iii];
						!_obj.checks?_obj.checks=[]:null;
						!_obj.selects?_obj.selects=[]:null;
						if(_obj.name=="saveimg"||_obj.name=="saveimgas"){
							for(var j=0;_obj.selects&&j<_obj.selects.length;j++){
								if(["n_notif","n_dlbar"].contains(_obj.selects[j].type)){
									_obj.checks.push({type:_obj.selects[j].type,value:(_obj.selects[j].value=="s_yes"?true:false)});
									_obj.selects.splice(j,1);
								}
							}
						}else if(_obj.name=="bookmarklnk"){
							for(var j=0;_obj.selects&&j<_obj.selects.length;j++){
								if(["n_notif"].contains(_obj.selects[j].type)){
									_obj.checks.push({type:_obj.selects[j].type,value:(_obj.selects[j].value=="s_yes"?true:false)});
									_obj.selects.splice(j,1);
									
								}
							}
						}else if(_obj.name=="savepage"){
							_obj.checks=[];
							_obj.checks.push({type:"n_closetab",value:false});
							_obj.checks.push({type:"n_notif",value:false});
							_obj.checks.push({type:"n_dlbar",value:true});
						}else if(_obj.name=="bookmark"){
							_obj.checks=[];
							_obj.checks.push({type:"n_notif",value:false});
							_obj.checks.push({type:"n_closetab",value:false});
						}else if(_obj.name=="newwin"){
							for(var j=0;_obj.selects&&j<_obj.selects.length;j++){
								if(["n_winincog"].contains(_obj.selects[j].type)){
									_obj.checks.push({type:_obj.selects[j].type,value:(_obj.selects[j].value=="s_yes"?true:false)});
									_obj.selects.splice(j,1);
									
								}
							}
						}else if(_obj.name=="reload"){
							for(var j=0;_obj.selects&&j<_obj.selects.length;j++){
								if(["n_reload_clear"].contains(_obj.selects[j].type)){
									_obj.checks.push({type:_obj.selects[j].type,value:(_obj.selects[j].value=="s_yes"?true:false)});
									_obj.selects.splice(j,1);
									
								}
							}
						}else if(_obj.name=="script"){
							for(var j=0;_obj.selects&&j<_obj.selects.length;j++){
								if(["n_jq"].contains(_obj.selects[j].type)){
									_obj.checks.push({type:_obj.selects[j].type,value:(_obj.selects[j].value=="s_yes"?true:false)});
									_obj.selects.splice(j,1);
									
								}
							}
						}else if(["next","previous","newtab","open","openclip","txtsearch","openlnk","openimg","imgsearch","crpages","source",""].contains(_obj.name)){
							for(var j=0;_obj.selects&&j<_obj.selects.length;j++){
								if(["n_pin"].contains(_obj.selects[j].type)){
									_obj.checks.push({type:_obj.selects[j].type,value:(_obj.selects[j].value=="s_pin"?true:false)});
									_obj.selects.splice(j,1);
									
								}
							}
						}else if(_obj.name=="scroll"){
							for(var j=0;_obj.selects&&j<_obj.selects.length;j++){
								if(["n_effect"].contains(_obj.selects[j].type)){
									_obj.checks.push({type:_obj.selects[j].type,value:(_obj.selects[j].value=="s_on"?true:false)});
									_obj.selects.splice(j,1);
									
								}
							}
						}else if(_obj.name=="pin"){
							_obj.selects=[];
							_obj.selects.push({type:"n_tab",value:"s_current"});
						}
						_obj.checks.length==0?delete _obj.checks:null;
						_obj.selects.length==0?delete _obj.selects:null;
					}
				}
			}
			if(!config.apps){

			}else{
				if(config.apps.rss){
					config.apps.rss.n_pin=config.apps.rss.n_pin=="s_pin"?true:false;
				}
				if(config.apps.recentht){
					config.apps.recentht.n_pin=config.apps.recentht.n_pin=="s_pin"?true:false;
				}
				if(config.apps.recentbk){
					config.apps.recentbk.n_pin=config.apps.recentbk.n_pin=="s_pin"?true:false;
				}
			}
			config.version=32;
			sub.saveConf(true);
		},
		_31:function(){
			console.log("31");
			var _drgtype0=["drg","sdrg"]
			var _drgtype=["tdrg","ldrg","idrg","tsdrg","lsdrg","isdrg"];
			var _erraction=["txtsearch","openlnk","openimg","imgsearch"];
			var _des=["Search texts in background","Open link in background","Open image in background"];
			for(var i=0;i<_drgtype0.length;i++){
				for(var ii=0;ii<_drgtype.length;ii++){
					for(var iii=0;config[_drgtype0[i]][_drgtype[ii]]&&iii<config[_drgtype0[i]][_drgtype[ii]].length;iii++){
						if(_erraction.contains(config[_drgtype0[i]][_drgtype[ii]][iii].name)&&_des.contains((config[_drgtype0[i]][_drgtype[ii]][iii].mydes?config[_drgtype0[i]][_drgtype[ii]][iii].mydes.value:null))){
							for(var j=0;j<config[_drgtype0[i]][_drgtype[ii]][iii].selects.length;j++){
								if(config[_drgtype0[i]][_drgtype[ii]][iii].selects[j].type=="n_optype"){
									config[_drgtype0[i]][_drgtype[ii]][iii].selects[j].value="s_back";
								}
							}
						}	
					}
				}
			}
			for(var i=0;i<config.mges.mges.length;i++){
				if(config.mges.mges[i].name=="newtab"){
					for(var ii=0;config.mges.mges[i].selects&&ii<config.mges.mges[i].selects.length;ii++){
						if(config.mges.mges[i].selects[ii].type=="n_optype"&&config.mges.mges[i].selects[ii].value=="new"){
							config.mges.mges[i].selects[ii].value="s_new";
						}
					}
				}
			}
			config.version=31;
			sub.saveConf(true);
		},
		f1to1_1:function(){
			console.log("1 to 1.1");
			for(var i=0;i<config.mges.mges.length;i++){
				if(config.mges.mges[i].name=="test"){
					config.mges.mges.splice(i,1);
					break;
				}
			}
			for(var i=0;i<config.mges.mges.length;i++){
				// if(config.mges.mges[i].name=="test"){
				// 	config.mges.mges.splice(i,1);
				// }
				if(config.mges.mges[i].name=="txtsearch"||config.mges.mges[i].name=="imgsearch"){
					config.mges.mges[i].selects.push({type:"n_encoding",value:"s_uri"});
				}
				for(var ii=0;config.mges.mges[i].selects&&ii<config.mges.mges[i].selects.length;ii++){
					if(config.mges.mges[i].selects[ii].type.indexOf("s_")==0){
						config.mges.mges[i].selects[ii].type=config.mges.mges[i].selects[ii].type.replace("s_","n_")
					}
					if(config.mges.mges[i].selects[ii].type=="txtengine"||config.mges.mges[i].selects[ii].type=="imgengine"){
						config.mges.mges[i].selects[ii].type="n_"+config.mges.mges[i].selects[ii].type;
					}
				}
			}
			var arraydrg=["tdrg","ldrg","idrg"];
			for(var i=0;i<3;i++){
				for(var ii=0;ii<config.drg[arraydrg[i]].length;ii++){
					if(config.drg[arraydrg[i]][ii].name=="txtsearch"
						||config.drg[arraydrg[i]][ii].name=="imgsearch"){
						config.drg[arraydrg[i]][ii].selects.push({type:"n_encoding",value:"s_uri"});
					}
					for(var iii=0;config.drg[arraydrg[i]][ii].selects&&iii<config.drg[arraydrg[i]][ii].selects.length;iii++){
						if(config.drg[arraydrg[i]][ii].selects[iii].type.indexOf("s_")==0){
							config.drg[arraydrg[i]][ii].selects[iii].type=config.drg[arraydrg[i]][ii].selects[iii].type.replace("s_","n_")
						}
						if(config.drg[arraydrg[i]][ii].selects[iii].type=="txtengine"||config.drg[arraydrg[i]][ii].selects[iii].type=="imgengine"){
							config.drg[arraydrg[i]][ii].selects[iii].type="n_"+config.drg[arraydrg[i]][ii].selects[iii].type;
						}
					}
				}
			}
			var arraydrg=["tsdrg","lsdrg","isdrg"];
			for(var i=0;i<3;i++){
				for(var ii=0;ii<config.sdrg[arraydrg[i]].length;ii++){
					if(config.sdrg[arraydrg[i]][ii].name=="txtsearch"
						||config.sdrg[arraydrg[i]][ii].name=="imgsearch"){
						config.sdrg[arraydrg[i]][ii].selects.push({type:"n_encoding",value:"s_uri"});
					}
					for(var iii=0;config.sdrg[arraydrg[i]][ii].selects&&iii<config.sdrg[arraydrg[i]][ii].selects.length;iii++){
						if(config.sdrg[arraydrg[i]][ii].selects[iii].type.indexOf("s_")==0){
							config.sdrg[arraydrg[i]][ii].selects[iii].type=config.sdrg[arraydrg[i]][ii].selects[iii].type.replace("s_","n_")
						}
						if(config.sdrg[arraydrg[i]][ii].selects[iii].type=="txtengine"||config.sdrg[arraydrg[i]][ii].selects[iii].type=="imgengine"){
							config.sdrg[arraydrg[i]][ii].selects[iii].type="n_"+config.sdrg[arraydrg[i]][ii].selects[iii].type;
						}
					}
				}
			}
			config.version=1.1;
			sub.saveConf(true);
		},
		f1_1to1_3:function(){
			console.log("1.1 to 1.2")
			var en=["txtengine","imgengine"];
			for(var i=0;i<en.length;i++){
				for(var ii=0;ii<config.general.engine[en[i]].length;ii++){
					if(!config.general.engine[en[i]][ii]){
						config.general.engine[en[i]].splice(ii,1);
					}
				}
			}
			config.version=1.3;
			sub.saveConf(true);
		},
		f1_3to1_4:function(){
			console.log("1.3 to 1.4");
			config.general.settings.notif=false;
			for(var i=0;i<config.mges.mges.length;i++){
				if(["up","down","top","bottom"].contains(config.mges.mges[i].name)){
					config.mges.mges[i].selects.push({type:"n_scroll",value:"s_"+config.mges.mges[i].name});
					config.mges.mges[i].name="scroll";
				}
			}
			config.version=1.4;
			sub.saveConf(true);
		},
		f1_4to1_5:function(){
			for(var i=0;i<config.mges.mges.length;i++){
				if(config.mges.mges[i].name=="scroll"&&!config.mges.mges[i].mydes.type){
					config.mges.mges[i].mydes.type=true;
					for(var ii=0;ii<config.mges.mges[i].selects.length;ii++){
						if(config.mges.mges[i].selects[ii].type=="n_scroll"){
							config.mges.mges[i].mydes.value=getDefault.i18n("init_scroll_"+config.mges.mges[i].selects[ii].value.substr(2))
						}
					}
				}
			}
			config.version=1.5;
			sub.saveConf(true);
		},
		f1_5to1_6:function(){
			config.general.settings.lang="lang_en";
			config.version=1.6;
			sub.saveConf(true);
		},
		f1_6to2_0:function(){
			config.plus={};
			config.plus.menuPin=false;
			if(config.general.engine.txtengine[0].url=="https://www.google.com/search?hl=zh-CN&q=%s"){
				config.general.engine.txtengine[0].url="https://www.google.com/search?q=%s";
			}
			config.version=2;
			sub.saveConf(true);
		},
		f2_0to2_2:function(){
			for(var i=0;i<config.mges.mges.length;i++){
				if(config.mges.mges[i].name=="close"){
					config.mges.mges[i].checks=[];
					config.mges.mges[i].checks[0]={type:"n_close_keep",value:false}
				}
				if(config.mges.mges[i].name=="recentbk"||config.mges.mges[i].name=="recentht"){
					config.mges.mges[i].selects=[];
					config.mges.mges[i].checks=[];
					config.mges.mges[i].selects=[
						{type:"n_target",value:"s_new"},
						{type:"n_new_position",value:"s_default"},
						{type:"n_pin",value:false}
					];
					config.mges.mges[i].checks[0]={type:"n_appwin_close",value:true}
				}
			}
			config.version=2.2;
			sub.saveConf(true);
		},
		f2_2to2_3:function(){
			for(var i=0;i<config.mges.mges.length;i++){
				if(config.mges.mges[i].name=="zoom1"){
					config.mges.mges[i].name="zoom";
				}
			}
			config.version=2.3;
			sub.saveConf(true);
		},
		f2_3to2_4:function(){
			for(var i=0;i<config.mges.mges.length;i++){
				var _flag=false,
					_obj=config.mges.mges[i];
				if(_obj.name=="recentbk"||_obj.name=="recentht"||_obj.name=="recentclosed"||_obj.name=="synced"){
					_flag=true;
				}else if(_obj.name=="rss"){
					if(!config.apps){config.apps={}}
					if(!config.apps.rss){config.apps.rss={}}
					if(!config.apps.rss.feed){config.apps.rss.feed=[]}
					if(!config.apps.rss.config){config.apps.rss.config={
						n_target:"s_back",
						n_index_new:"s_default",
						n_pin:"s_unpin",
						n_appwin_close:false						
					}}
					config.apps.rss.feed.push(_obj.texts[0].value);
					_flag=true;
				}
				if(_flag){
					config.mges.mges[i]={}
					config.mges.mges[i]={
						name:_obj.name,
						direct:_obj.direct,
						mydes:_obj.mydes,
						texts:[],
						checks:[],
						selects:[]
					}					
				}
			}
			delete config.plus.menuPin;
			config.version=2.41;
			sub.saveConf(true);
		},
		f2_4to2_41:function(){
			config.mges.mges=defaultConf.mges.mges;
			config.version=2.41;
			sub.saveConf(true);
			alert("Hi,I am so sorry.\nI made a mistake, smartUp's mouse gestures can't work. \nThe mouse gestures actions have been reseted!");
		},
		f2_41to2_5:function(){
			if(config.general.settings.boxzoom===undefined){
				config.general.settings.boxzoom=false;
			}
			config.version=2.5;
			sub.saveConf(true);
		},
		f2_5to2_6:function(){
			for(var i=0;i<config.general.engine.txtengine.length;i++){
				if(config.general.engine.txtengine[i].url=="http://image.baidu.com/i?objurl=%s"){
					config.general.engine.txtengine[i].url="http://www.baidu.com/s?wd=%s";
				}
			}
			config.version=2.6;
			sub.saveConf(true);
		},
		f2_6to2_7:function(){
			if(config.version==2.61){
				config.mges.ui.direct.width=defaultConf.mges.ui.direct.width;
				config.mges.ui.direct.style=defaultConf.mges.ui.direct.style;
				config.mges.ui.allaction=defaultConf.mges.ui.allaction;
				config.drg.ui.direct.width=defaultConf.drg.ui.direct.width;
				config.drg.ui.direct.style=defaultConf.drg.ui.direct.style;
				config.drg.ui.allaction=defaultConf.drg.ui.allaction;
			}else if(config.version==2.62){

			}else{
				config.mges.ui.note=defaultConf.mges.ui.note;
				config.mges.ui.tip.withdir=false;
				config.mges.ui.direct.width=defaultConf.mges.ui.direct.width;
				config.mges.ui.direct.style=defaultConf.mges.ui.direct.style;
				config.mges.ui.allaction=defaultConf.mges.ui.allaction;
				config.drg.ui.note=defaultConf.drg.ui.note;
				config.drg.ui.tip.withdir=true;
				config.drg.ui.direct.width=defaultConf.drg.ui.direct.width;
				config.drg.ui.direct.style=defaultConf.drg.ui.direct.style;
				config.drg.ui.allaction=defaultConf.drg.ui.allaction;		
			}
			config.version=2.7;
			sub.saveConf(true);
		},
		f2_7to2_8:function(){
			var obj=[config.mges.mges,config.drg.tdrg,config.drg.ldrg,config.drg.idrg,config.sdrg.tsdrg,config.sdrg.lsdrg,config.sdrg.isdrg];
			for(var ii=0;ii<obj.length;ii++){
				for(var i=0;i<obj[ii].length;i++){
					if(obj[ii][i].mydes&&!obj[ii][i].mydes.value){
						delete obj[ii][i].mydes;
					}
					if(obj[ii][i].note&&!obj[ii][i].note.value){
						delete obj[ii][i].note;
					}
					if(obj[ii][i].selects&&obj[ii][i].selects.length==0){
						delete obj[ii][i].selects;
					}
					if(obj[ii][i].texts&&obj[ii][i].texts.length==0){
						delete obj[ii][i].texts;
					}
					if(obj[ii][i].checks&&obj[ii][i].checks.length==0){
						delete obj[ii][i].checks;
					}
					if(obj[ii][i].ranges&&obj[ii][i].ranges.length==0){
						delete obj[ii][i].ranges;
					}

					if(obj[ii][i].type){delete obj[ii][i].type}
					if(obj[ii][i].tip){delete obj[ii][i].tip}
					if(obj[ii][i].name=="script"&&obj[ii][i].texts){
						delete obj[ii][i].texts;
					}
				}				
			}
			config.general.settings.theme="colorful";
			config.version=2.8;
			sub.saveConf(true);
		},
		f2_8to2_9:function(){
			config.apps?(delete config.apps):null;
			config.general.settings.boxzoom?delete config.general.settings.boxzoom:null;
			var _array=["n_reload","n_stop","n_target_np","n_new_position","n_close","n_target","n_switchtab","n_move","n_detach","n_copytabele_target","n_win_type","n_win_incog","n_bookmark","n_savepage","n_mail_target"];
			var _obj={
				n_reload:"n_tab",
				n_stop:"n_tab",
				n_target_np:"n_optype",
				n_new_position:"n_position",
				n_close:"n_tab",
				n_target:"n_optype",
				n_switchtab:"n_position",
				n_move:"n_position_lrhl",
				n_detach:"n_tab",
				n_copytabele_target:"n_tab_single",
				n_win_type:"n_wintype",
				n_win_incog:"n_winincog",
				n_bookmark:"n_tab",
				n_savepage:"n_tab",
				n_mail_target:"n_tab"
			}

			var _arrayobj=[config.sdrg.tsdrg,config.sdrg.isdrg,config.sdrg.lsdrg,config.drg.tdrg,config.drg.ldrg,config.drg.idrg,config.mges.mges];
			for(var i=0;i<_arrayobj.length;i++){
				for(var ii=0;ii<_arrayobj[i].length;ii++){
					for(var iii=0;_arrayobj[i][ii].selects&&iii<_arrayobj[i][ii].selects.length;iii++){
						if(_array.contains(_arrayobj[i][ii].selects[iii].type)){
							_arrayobj[i][ii].selects[iii].type=_obj[_arrayobj[i][ii].selects[iii].type];
						}
					}
				}
			}

			for(var i=0;i<config.mges.mges.length;i++){
				if(config.mges.mges[i].name=="switchtab"){
					config.mges.mges[i].selects[0].type="n_tab_lrhl";
				}
				if(config.mges.mges[i].name=="saveimg"){
					config.mges.mges[i].selects.push({type:"n_notif",value:"s_yes"})
				}
				if(config.mges.mges[i].name=="bookmark"){
					config.mges.mges[i].selects.push({type:"n_notif",value:"s_yes"})
				}
			}

			for(var i=0;i<config.general.script.script.length;i++){
				config.general.script.script[i].content=config.general.script.script[i].script;
				delete config.general.script.script[i].script;
			}
			for(var i=0;i<config.general.script.script.length;i++){
				delete config.general.script.script[i].script;
			}
			for(var i=0;i<config.general.engine.txtengine.length;i++){
				config.general.engine.txtengine[i].content=config.general.engine.txtengine[i].url;
			}
			for(var i=0;i<config.general.engine.txtengine.length;i++){
				delete config.general.engine.txtengine[i].url;
			}
			for(var i=0;i<config.general.engine.imgengine.length;i++){
				config.general.engine.imgengine[i].content=config.general.engine.imgengine[i].url;
			}
			for(var i=0;i<config.general.engine.imgengine.length;i++){
				delete config.general.engine.imgengine[i].url;
			}

			config.general.settings.appnotif=true;
			config.version=2.9;
			sub.saveConf(true);
		},
		f29tof30:function(){
			var _apps=["rss","tablist","random","extmgm","recentbk","recentht","recentclosed","synced","base64","qr","numc","speaker"];
			for(var i=0;i<_apps.length;i++){
				if(!config.apps){break;}
				if(config.apps[_apps[i]]&&config.apps[_apps[i]].config){
					if(typeof config.apps[_apps[i]].config=="object"){
						delete config.apps[_apps[i]];
					}
				}
			}

			for(var i=0;i<config.drg.idrg.length;i++){
				if(config.drg.idrg[i].name=="saveimg"){
					//config.drg.idrg[i].selects.push({type:"n_notif",value:"s_yes"})
					config.drg.idrg[i].selects?null:config.drg.idrg[i].selects=[];
					config.drg.idrg[i].selects.push({type:"n_notif",value:"s_yes"});
				}
			}
			for(var i=0;i<config.drg.ldrg.length;i++){
				if(config.drg.ldrg[i].name=="bookmark"){
					config.drg.ldrg[i].selects.push({type:"n_notif",value:"s_yes"})
				}
			}
			for(var i=0;i<config.sdrg.isdrg.length;i++){
				if(config.sdrg.isdrg[i].name=="saveimg"){
					config.sdrg.isdrg[i].selects?null:config.sdrg.isdrg[i].selects=[];
					config.sdrg.isdrg[i].selects.push({type:"n_notif",value:"s_yes"});
				}
			}
			for(var i=0;i<config.sdrg.lsdrg.length;i++){
				if(config.sdrg.lsdrg[i].name=="bookmark"){
					config.sdrg.lsdrg[i].selects.push({type:"n_notif",value:"s_yes"})
				}
			}

			var _drgtype0=["drg","sdrg"]
			var _drgtype=["tdrg","ldrg","idrg","tsdrg","lsdrg","isdrg"];
			var _erraction=["txtsearch","openlnk","openimg","imgsearch"];
			var _errobj={
				txtsearch:[{"type":"n_txtengine","value":"0"},{"type":"n_encoding","value":"s_none"},{"type":"n_optype","value":"s_current"},{"type":"n_position","value":"s_default"},{"type":"n_pin","value":"s_unpin"}],
				openlnk:[{"type":"n_optype","value":"s_current"},{"type":"n_position","value":"s_default"},{"type":"n_pin","value":"s_unpin"}],
				openimg:[{"type":"n_optype","value":"s_current"},{"type":"n_position","value":"s_default"},{"type":"n_pin","value":"s_unpin"}],
				imgsearch:[{"type":"n_imgengine","value":"0"},{"type":"n_encoding","value":"s_none"},{"type":"n_optype","value":"s_current"},{"type":"n_position","value":"s_default"},{"type":"n_pin","value":"s_unpin"}]
			}
			for(var i=0;i<_drgtype0.length;i++){
				for(var ii=0;ii<_drgtype.length;ii++){
					for(var iii=0;config[_drgtype0[i]][_drgtype[ii]]&&iii<config[_drgtype0[i]][_drgtype[ii]].length;iii++){
						if(_erraction.contains(config[_drgtype0[i]][_drgtype[ii]][iii].name)&&!config[_drgtype0[i]][_drgtype[ii]][iii].selects){
							config[_drgtype0[i]][_drgtype[ii]][iii].selects={}
							config[_drgtype0[i]][_drgtype[ii]][iii].selects=_errobj[config[_drgtype0[i]][_drgtype[ii]][iii].name]
						}	
					}
				}
			}

			config.mges.settings.txttourl=true;
			config.mges.settings.lnktoimg=false;
			config.version=30;
			sub.saveConf(true);
		}
	},
	funOnMessage:function(message,sender,sendResponse){
		console.log(message);
		console.log(sender);
		console.log(sendResponse);
		sub.message=message;
		let getConf=function(){
			let drawType=message.drawType,
				confType=config[drawType[0]][drawType[1]],
				direct=message.direct,
				theName="",
				theConf="";
			for(var i=0;i<confType.length;i++){
				if(confType[i].direct==direct){
					theName=confType[i].name;
					theConf=confType[i];
					break;
				}
				if(i==confType.length-1){
					theConf={name:null/*,mydes:null*/}
				}
			}
			return theConf;			
		}
		switch(message.type){
			case"evt_getconf":
			case"pop_getconf":
			case"opt_getconf":
				let _conf={
					type:message.type,
					defaultConf:defaultConf,
					config:config,
					devMode:devMode,
					os:sub.cons.os
				}
				sendResponse(_conf);
				break;
			case"opt_getpers":
				sub.checkPermission(message.value.thepers,message.value.theorgs,message.value.theFunction,message.value.msg);
				break;
			case"per_getconf":
				sendResponse(sub.cons.permissions);
				break;
			case"apps_saveconf":
				sub.action.apps_saveconf(message,sendResponse);
				break;
			case"apps_test":
				sendResponse({value:false});
				break;
			case"getappconf":
				sendResponse(sub.cons[message.apptype]);
				break;
			case"apps_getvalue":
				sendResponse({type:message.apptype,config:config.apps[message.apptype],value:sub.cons[message.apptype]})
				break;
			case"action_np":
				sub.action.next();
				break;
			case"reloadconf":
				config=message.value;
				loadConfig();
				break;
			case"saveConf":
				sub.cons.lastConf=config;
				config=message.value;
				sub.saveConf(true,sendResponse);
				return true;
			case"per_clear":
				sub.cons.permissions={};
				saveSessionState("_su_permissions",{});
				break;
			case"getpers":
				sub.initpers();
				break;
			case"scroll":
				sendResponse({type:sub.cons.scroll.type,effect:sub.cons.scroll.effect});
				break;
			case"zoom":
				sendResponse({value:sub.cons.zoom});
				break;
			case"action_pop":
				let _index=message.index;
					/*theConf=config.pop.actions[_index]*/; //message.popvalue;
				sub.theConf=config.pop.actions[_index];
				if(config.pop.settings.type=="front"){
					chrome.tabs.query({active:true,currentWindow:true},function(tabs){
						sub.curTab=tabs[0];
						chrome.tabs.sendMessage(tabs[0].id,{type:"pop"},function(response){
							if(response&&response.type=="action_pop"){
								sub.message=response;
								sub.extID=chrome.runtime.id?chrome.runtime.id:null;
								sub.initCurrent(null,sub.theConf);
								console.log(sub.message)
							}
						});
					})
				}else{
					sub.initCurrent(sender,sub.theConf);
				}
				//set last as default
				if(_index!==0&&config.pop.settings.last){
					config.pop.actions[_index]=config.pop.actions[0];
					config.pop.actions[0]=sub.theConf;
					sub.saveConf();
				}
				break;
			case"action_rges":
				let rgesType=message.sendValue.buttons==1?0:1;
					/*theConf=config.rges.actions[rgesType]*/;
				sub.theConf=config.rges.actions[rgesType];
				sub.initCurrent(sender,sub.theConf);
				break;
			case"action_wges":
				let _id;
				if(message.sendValue.buttons==1){
					if(message.sendValue.wheelDelta<0){_id=0;}else{_id=1}
				}else if(message.sendValue.buttons==2){
					if(message.sendValue.wheelDelta<0){_id=2;}else(_id=3)
				}
				sub.theConf=config.wges.actions[_id];
				if(sub.theConf.name=="scroll"){//fix action scrollame});
					setTimeout(function(){
						sub.initCurrent(sender,sub.theConf);
					},200)
					return
				}
				sub.initCurrent(sender,sub.theConf)
				break;
			case"action_dca":
				sub.theConf=config.dca.actions[0];
				if(sub.theConf.name=="scroll"){//fix action scrollame});
					setTimeout(function(){
						sub.initCurrent(sender,sub.theConf);
					},200)
					return
				}
				sub.initCurrent(sender,sub.theConf)				
				break;
			case"gettip":
				sub.theConf=getConf();
				let _sendConf={};
					_sendConf.config=sub.theConf;
					_sendConf.type="tip";
					_sendConf.tip=sub.theConf.name?(sub.theConf.mydes&&sub.theConf.mydes.type&&sub.theConf.mydes.value?sub.theConf.mydes.value:sub.getI18n(sub.theConf.name)):null;
					_sendConf.note=sub.theConf.note;
					_sendConf.allaction=[];
				//get all actions
				let _confType=config[message.drawType[0]][message.drawType[1]];
				if(config[sub.message.drawType[0]].ui.allaction.enable){
					for(let i=0;i<_confType.length;i++){
						if(_confType[i].direct.indexOf(message.direct)==0
							&&_confType[i].direct.length>message.direct.length){
							let _action={
								direct:_confType[i].direct,
								tip:(_confType[i].mydes&&_confType[i].mydes.type&&_confType[i].mydes.value)?_confType[i].mydes.value:sub.getI18n(_confType[i].name)
							}
							_sendConf.allaction.push(_action);
						}
						if(i==_confType.length-1&&_sendConf.allaction.length==0){
							_sendConf.allaction=null;
						}
					}
				}
				console.log(_sendConf)
				sendResponse(_sendConf);
				break;
			case"action_ksa":
				sub.theConf=config.ksa.actions[sub.message.id];
				if(sub.theConf.name=="paste"){//for action paste
					sendResponse(sub.theConf);//error log, if none sendResponse
					var ksaTabId=sender&&sender.tab?sender.tab.id:null;
					sub.checkPermission(["clipboardRead"],null,function(){
						clipboardRead().then(function(text){
							sub.theConf.paste=text;
							sub.theConf.typeAction="paste";
							if(ksaTabId!==null){
								chrome.tabs.sendMessage(ksaTabId,{type:"actionPaste",value:sub.theConf},function(){void chrome.runtime.lastError;});
							}
						});
					});
				}else{
					console.log("s")
					sendResponse(sub.theConf);
				}
				sub.initCurrent(sender,sub.theConf);
				break		
			case"action":
				sub.theConf=getConf();
				sub.theConf.type="action";
				if(sub.theConf.name=="paste"){//for action paste
					sendResponse(sub.theConf);//error log, if none sendResponse
					var actTabId=sender&&sender.tab?sender.tab.id:null;
					sub.checkPermission(["clipboardRead","clipboardWrite"],null,function(){
						clipboardRead().then(function(text){
							sub.theConf.paste=text;
							sub.theConf.typeAction="paste";
							if(actTabId!==null){
								chrome.tabs.sendMessage(actTabId,{type:"actionPaste",value:sub.theConf},function(){void chrome.runtime.lastError;});
							}
						});
					});
				}else{
					console.log("s")
					sendResponse(sub.theConf);
				}
				sub.initCurrent(sender,sub.theConf);
				break
			case"getDonateData":
				sendResponse({type:"donateData",value:sub.cons.donateData})
				break;
			case"setDonateData":
				sub.cons.donateData=message.value;
				break;
			case"appsAction":
				sub.apps[message.app][message.action](message,sender,sendResponse);
				//sub.appsAction(message,sendResponse);
				break;
		}
	},
	appsAction:function(message,sendResponse){
		sub.apps[message.app][message.action](message,sendResponse);
	},
	apps:{
		autoreload:{
			clearTimers:function(tabId){
				if(autoreloadTimers[tabId]){
					clearInterval(autoreloadTimers[tabId].timer);
					clearInterval(autoreloadTimers[tabId].countDown);
					delete autoreloadTimers[tabId];
				}
			},
			reload:function(message,sender,sendResponse){
				var tabId=sender&&sender.tab?sender.tab.id:null;
				if(tabId===null){return;}
				if(message.value.type=="start"){
					if(!sub.cons.autoreload){
						sub.cons.autoreload={};
					}
					this.clear(message,sender,sendResponse);
					var intervalSec=Math.max(1,Number(message.value.interval)||10);
					sub.cons.autoreload[tabId]={
						interval:intervalSec,
						timeRemain:intervalSec,
						iconCountdown:!!message.value.iconCountdown,
						bypassCache:!!message.value.bypassCache,
						nextReloadAt:Date.now()+intervalSec*1000
					};
					saveSessionState("_su_autoreload",sub.cons.autoreload);
					if(chrome.alarms){
						chrome.alarms.create("su_autoreload_"+tabId,{periodInMinutes:intervalSec/60});
					}
					autoreloadTimers[tabId]={};
					if(sub.cons.autoreload[tabId].iconCountdown){
						chrome.action.setBadgeText({text:String(intervalSec),tabId:tabId},function(){void chrome.runtime.lastError;});
					}
					autoreloadTimers[tabId].countDown=setInterval(function(){
						var entry=sub.cons.autoreload&&sub.cons.autoreload[tabId];
						if(!entry){return;}
						entry.timeRemain=Math.max(0,Math.ceil((entry.nextReloadAt-Date.now())/1000));
						if(entry.iconCountdown){
							chrome.action.setBadgeText({text:String(entry.timeRemain),tabId:tabId},function(){void chrome.runtime.lastError;});
						}
					},1000);
					if(intervalSec<30){
						autoreloadTimers[tabId].timer=setInterval(function(){
							var entry=sub.cons.autoreload&&sub.cons.autoreload[tabId];
							if(!entry){return;}
							chrome.tabs.reload(tabId,{bypassCache:entry.bypassCache},function(){void chrome.runtime.lastError;});
							entry.nextReloadAt=Date.now()+entry.interval*1000;
							entry.timeRemain=entry.interval;
							saveSessionState("_su_autoreload",sub.cons.autoreload);
						},intervalSec*1000);
					}
				}else{
					this.clear(message,sender,sendResponse);
				}
			},
			clear:function(message,sender,sendResponse,explicitTabId){
				var tabId=(explicitTabId!==undefined)?explicitTabId:(sender&&sender.tab?sender.tab.id:null);
				if(tabId===null){return;}
				sub.apps.autoreload.clearTimers(tabId);
				if(chrome.alarms){
					chrome.alarms.clear("su_autoreload_"+tabId,function(){void chrome.runtime.lastError;});
				}
				if(sub.cons.autoreload&&sub.cons.autoreload[tabId]){
					delete sub.cons.autoreload[tabId];
					saveSessionState("_su_autoreload",sub.cons.autoreload);
				}
				chrome.action.setBadgeText({text:"",tabId:tabId},function(){void chrome.runtime.lastError;});
			},
			getConf:function(message,sender,sendResponse){
				sendResponse({config:config.apps[message.app],value:sub.cons[message.app],tabId:sender.tab.id});
			}
		},
		rss:{
			getMessage:function(message,sender,sendResponse){
				console.log(message);
				var url=message.value;
				var tabId=sender&&sender.tab?sender.tab.id:null;
				fetch(url)
					.then(response => response.text())
					.then(str => sendToOffscreen({action:"parseRss",xml:str,defaultImg:chrome.runtime.getURL("/image/rss.svg")}))
					.then(resp=>{
						if(resp&&resp.ok&&tabId!==null){
							chrome.tabs.sendMessage(tabId,{type:"rssData",value:resp.data,feedURL:url},function(){void chrome.runtime.lastError;});
						}
					})
					.catch(err=>console.log(err))
			},
			openItem:function(message){
				let _URL=message.value,
					_Target=config.apps[message.app].n_optype,
					_Index=sub.getIndex(config.apps[message.app].n_position,"new")[0],
					_Pin=config.apps[message.app].n_pin;
				sub.open(_URL,_Target,_Index,_Pin);
			}
		},
		tablist:{
			tabClose:function(message){
				message.value?chrome.tabs.remove(Number(message.value)):null;			
			},
			tabSwitch:function(message){
				message.value?chrome.tabs.update(Number(message.value),{active:true}):null;
			}
		},
		jslist:{
			jsRun:function(message){
				console.warn("smartUp MV3: arbitrary custom script execution is not supported.");
				sub.showNotif("basic",sub.getI18n("ext_name"),"Manifest V3 does not allow executing arbitrary custom script strings.");
			}
		},
		appslist:{
			openApp:function(message){
				sub.action[message.value]();
			}
		},
		recentbk:{
			openItem:function(message){
				let _URL=message.value,
					_Target=config.apps[message.app].n_optype,
					_Index=sub.getIndex(config.apps[message.app].n_position,"new")[0],
					_Pin=config.apps[message.app].n_pin;
				sub.open(_URL,_Target,_Index,_Pin);
			}
		},
		recentht:{
			openItem:function(message){
				let _URL=message.value,
					_Target=config.apps[message.app].n_optype,
					_Index=sub.getIndex(config.apps[message.app].n_position,"new")[0],
					_Pin=config.apps[message.app].n_pin;
				sub.open(_URL,_Target,_Index,_Pin);
			}
		},
		recentclosed:{
			openItem:function(message){
				chrome.sessions.restore(message.value);
			}
		},
		synced:{
			openItem:function(message){
				chrome.sessions.restore(message.value);
			}
		},
		speaker:{
			speak:function(message){
					switch(message.value.type){
						case"play":
							if(!message.value.txt){return;}
							var _conf=config.apps[message.app];
							var _text=message.value.txt;
							var _voice={};
							chrome.tts.getVoices(function(voices){
								for(var i=0;i<voices.length;i++){
									if(voices.voiceName==_conf.voicename){
										if(voices[i].gender){_voice.gender=_conf.n_gender.substr(2);}
										_voice.voiceName=voices[i].n_voicename;
										_voice.rate=_conf.n_rate;
										_voice.pitch=_conf.n_pitch;
										_voice.volume=_conf.n_volume;
										break;
									}
								}
								chrome.tts.speak(_text,_voice);
							})
							break;
						case"pause":
							chrome.tts.pause()
							break;
						case"resume":
							chrome.tts.resume()
							break;
						case"stop":
							chrome.tts.stop()
							break;
					}
			}
		},
		savepdf:{
			savePDF:function(message){
				console.log("s")
				chrome.tabs.saveAsPDF(message.value);
			}
		},
		extmgm:{
			action:function(message,sender,sendResponse){
				switch(message.value.actionType){
					case"enable":
					case"disable":
						if(message.value.id==sub.extID||(config.apps.extmgm.always&&config.apps.extmgm.always.contains(message.value.id))){break}
						chrome.management.setEnabled(message.value.id,message.value.actionType=="enable"?true:false,function(){});
						break;
					case"disableall":
						for(var i=0;i<sub.cons.extmgm.ext_enabled.length;i++){
							if(sub.cons.extmgm.ext_enabled[i].id==sub.extID||(config.apps.extmgm.always&&config.apps.extmgm.always.contains(sub.cons.extmgm.ext_enabled[i].id))){
								continue;
							}
							chrome.management.setEnabled(sub.cons.extmgm.ext_enabled[i].id,false);
						}
						break;
				}
				sendResponse({type:"extmgm",actionDone:true});
			},
			getext:function(message,sender,sendResponse){
				let _config=config.apps.extmgm.exts[message.value].id,
					_exts=[];
				for(var i=0;i<_config.length;i++){
					for(var ii=0;ii<sub.cons.extmgm.exts.length;ii++){
						if(_config[i]==sub.cons.extmgm.exts[ii].id){
							_exts.push(sub.cons.extmgm.exts[ii]);
							continue;
						}
					}
				}
				
				sendResponse({exts:_exts})
				// let _config=config.apps.extmgm.exts[message.value].id,
				// 	_exts=[];
				// for(var i=0;i<_config.length;i++){
				// 	for(var ii=0;ii<sub.cons.extmgm.exts.length;ii++){
				// 		if(_config[i]==sub.cons.extmgm.exts[ii].id){
				// 			_exts.push(sub.cons.extmgm.exts[ii]);
				// 			continue;
				// 		}
				// 	}
				// }
				
				// sendResponse({exts:_exts})
			},
			getAllExt:function(message,sender,sendResponse){
				sendResponse({exts:sub.cons.extmgm.exts});
				console.log(message.extsEnable)
				if(message.extsEnable){
					for(var i=0;i<sub.cons.extmgm.exts.length;i++){
						if(sub.cons.extmgm.exts[i].id==sub.extID||(config.apps.extmgm.always&&config.apps.extmgm.always.contains(sub.cons.extmgm.exts[i].id))){continue;}
						if(message.extsEnable.id.contains(sub.cons.extmgm.exts[i].id)){
							chrome.management.setEnabled(sub.cons.extmgm.exts[i].id,true);
						}else{
							chrome.management.setEnabled(sub.cons.extmgm.exts[i].id,false);
						}
					}
				}
				if(message.extsLast){
					for(var i=0;i<sub.cons.extmgm.exts.length;i++){
						if(sub.cons.extmgm.exts[i].id==sub.extID||(config.apps.extmgm.always&&config.apps.extmgm.always.contains(sub.cons.extmgm.exts[i].id))){continue;}
						if(message.extsLast.contains(sub.cons.extmgm.exts[i].id)){
							chrome.management.setEnabled(sub.cons.extmgm.exts[i].id,true);
						}else{
							chrome.management.setEnabled(sub.cons.extmgm.exts[i].id,false);
						}
					}
				}
			},
			itemDisable:function(message,sender,sendResponse){
				console.log(message)
				chrome.management.setEnabled(message.extId,false);
			},
			itemEnable:function(message,sender,sendResponse){
				console.log(message)
				chrome.management.setEnabled(message.extId,true);
			},
			itemOpturl:function(message,sender,sendResponse){
				sub.open(message.url);
			},
			itemUninstall:function(message,sender,sendResponse){
				//chrome.management.uninstall(message.extId,{showConfirmDialog:false});
				chrome.management.uninstall(message.extId,{showConfirmDialog:config.apps.extmgm.n_uninstallconfirm},function(s){
					console.log("s")
					chrome.management.getAll(function(exts){
						let _exts=[];
						for(var i=0;i<exts.length;i++){
							_exts.push(exts[i].id)
						}
						console.log(_exts);
						if(!_exts.contains(message.extId)){
							chrome.tabs.sendMessage(sender.tab.id,{type:"itemUninstall",id:message.id,extId:message.extId});
						}
					})
				});
			},
			enableAll:function(message,sender,sendResponse){
				chrome.management.getAll(function(exts){
					for(var i=0;i<exts.length;i++){
						chrome.management.setEnabled(exts[i].id,true);
					}
				})
			},
			disableAll:function(message,sender,sendResponse){
				chrome.management.getAll(function(exts){
					for(var i=0;i<exts.length;i++){
						if(exts[i].id==sub.extID||(config.apps.extmgm.always&&config.apps.extmgm.always.contains(exts[i].id))){continue;}
						chrome.management.setEnabled(exts[i].id,false);
					}
				})
			}
		},
		lottery:{
			getData:function(message,sender,sendResponse){
				chrome.tabs.sendMessage(sender.tab.id,{type:"data",value:[]});
				return;
				let urlOBJ={
					"lottery_dlt":"http://www.lottery.gov.cn/api/lottery_kj_detail.jspx?_ltype=4&_term="+message.value.term,
					"lottery_pls":"http://www.lottery.gov.cn/api/lottery_kj_detail.jspx?_ltype=5&_term="+message.value.term
				}
				switch(message.value.type){
					case"lottery_dlt":
					case"lottery_pls":
						fetch(urlOBJ[message.value.type])
							.then(response => response.text())
							.then(text => JSON.parse(DOMPurify.sanitize(text)))
							.then(arrayData => arrayData[0])
							.then(lottoryData =>{
								chrome.tabs.sendMessage(sender.tab.id,{type:"data",value:lottoryData.codeNumber,lotteryType:message.value.type});
							})
							.catch(err=>console.log(err))
						break;
					case"lottery_ssq":
						var formData = new FormData();
							formData.append("lottery_type", "tb");
							formData.append("r", 1522867870);
							formData.append("no", message.value.term);
						var _options={
							method:"POST",
							body:formData
						}
						fetch("http://east.swlc.net.cn/LotteryNew/AnnouncementDetail.aspx",_options)
							.then(response => response.text())
							.then(str => sendToOffscreen({action:"parseLotteryData",html:str,start:5,end:12}))
							.then(resp=>{
								if(resp&&resp.ok){
									chrome.tabs.sendMessage(sender.tab.id,{type:"data",value:resp.data,lotteryType:message.value.type});
								}
							})
						break;
					case"lottery_sd":
						var formData = new FormData();
							formData.append("lottery_type", "3d");
							formData.append("r", 1522867870);
							formData.append("no", message.value.term);
						var _options={
							method:"POST",
							body:formData
						}
						fetch("http://east.swlc.net.cn/LotteryNew/AnnouncementDetail.aspx",_options)
							.then(response => response.text())
							.then(str => sendToOffscreen({action:"parseLotteryData",html:str,start:5,end:8}))
							.then(resp=>{
								if(resp&&resp.ok){
									chrome.tabs.sendMessage(sender.tab.id,{type:"data",value:resp.data,lotteryType:message.value.type});
								}
							})
						break;
				}
			},
			getTerm:function(message,sender,sendResponse){
				let urlOBJ={
					"lottery_dlt":"http://www.lottery.gov.cn/api/get_typeBytermList.jspx?_ltype=4",
					"lottery_pls":"http://www.lottery.gov.cn/api/get_typeBytermList.jspx?_ltype=5",
					"lottery_ssq":"http://www.cwl.gov.cn/cwl_admin/kjxx/findIssue"
				}
				switch(message.value.type){
					case"lottery_dlt":
					case"lottery_pls":
						fetch(urlOBJ[message.value.type])
							.then(response => response.text())
							.then(text => JSON.parse(text))
							.then(arrayData => arrayData[0])
							.then(termData =>{
								console.log(termData);
								chrome.tabs.sendMessage(sender.tab.id,{type:"term",value:termData.tremList});
							})
						break
					case"lottery_ssq":
						var formData = new FormData();
							formData.append("lottery_type", "tb");
							formData.append("r", 1522867870);
							formData.append("no", "2019062");
						var _options={
							method:"POST",
							body:formData
						}
						fetch("http://east.swlc.net.cn/LotteryNew/AnnouncementDetail.aspx",_options)
							.then(response => response.text())
							.then(str => sendToOffscreen({action:"parseLotteryTerm",html:str}))
							.then(resp=>{
								if(resp&&resp.ok){
									chrome.tabs.sendMessage(sender.tab.id,{type:"term",value:resp.data});
								}
							})
						break;
					case"lottery_sd":
						var formData = new FormData();
							formData.append("lottery_type", "3d");
							formData.append("r", 1522867870);
							formData.append("no", "2019217");
						var _options={
							method:"POST",
							body:formData
						}
						fetch("http://east.swlc.net.cn/LotteryNew/AnnouncementDetail.aspx",_options)
							.then(response => response.text())
							.then(str => sendToOffscreen({action:"parseLotteryTerm",html:str}))
							.then(resp=>{
								if(resp&&resp.ok){
									chrome.tabs.sendMessage(sender.tab.id,{type:"term",value:resp.data});
								}
							})
						break;
				}
			}
		},
		pxmovie:{
			getList:function(message,sender,sendResponse){
				chrome.tabs.sendMessage(sender.tab.id,{type:"list",value:[]});
			},
			getData:function(message,sender,sendResponse){
				chrome.tabs.sendMessage(sender.tab.id,{type:"data",value:{info:[],dl:[],des:"",name:""}});
			}
		},
		homepage:{
			openItem:function(message,sender,sendResponse){
				let _URL=message.value,
					_Target=config.apps[message.app].n_optype,
					_Index=sub.getIndex(config.apps[message.app].n_position,"new")[0],
					_Pin=config.apps[message.app].n_pin;
				sub.open(_URL,_Target,_Index,_Pin);
			},
			getImageURL:async function(message,sender,sendResponse){
				let db=await sub.IDB.DBGet("homepage"),
					data;
				if(db.version<2){
					db.close();
					data=await sub.IDB.initApps("homepage");
					console.log(data)
				}else{
					data=await sub.IDB.itemGet(db,"bingimg",0);
				}
				console.log(data)
				if(data){
					data={
						id:0,
						imageURL:data.base64,
						copyrightString:data.copyrightString,
						copyrightURL:data.copyrightURL
					}
					chrome.tabs.sendMessage(sender.tab.id,{type:"imageURL",value:data});
					return;
				}

				try {
					let response = await fetch("https://bing.com/HPImageArchive.aspx?idx=0&n=1");
					let xmlText = await response.text();
					let resp = await sendToOffscreen({action:"parseBingImage",xml:xmlText});
					if(resp&&resp.ok){
						let _data=resp.data;
						if(getMeta("homepageURL")!=_data.imageURL){
							chrome.tabs.sendMessage(sender.tab.id,{type:"imageURL",value:_data});
							sub.apps.homepage.getImage(message,sender,sendResponse,_data);
						}
					}
				} catch(e) {
					console.log(e.toString());
				}
			},
			getImage:async function(message,sender,sendResponse,data){
				return;
			},
			setListId:function(message,sender,sendResponse){
				setMeta("homepageListId",message.value);
			}
		},
		tbkjx:{
			getData:function(message,sender,sendResponse){
				// =======================
				// let _url="tbkjx.json",
				// 	_configURL="https://quan.zimoapps.com/push/config.json"+"?"+sub.date.getTime();
				// =======================
				let _url="https://quan.zimoapps.com/push/tbkjx.json",
					_configURL="https://quan.zimoapps.com/push/config.json"+"?"+sub.date.getTime();
				fetch(_configURL)
					.then(response=>response.json())
					.then(json=>{
						console.log(_configURL);
						if(!getMeta("tbkjx_dataversion")||Number(json.version)>=sub.date.get()){
							_url=_url+"?"+sub.date.get().toString();
							setMeta("tbkjx_dataversion",json.version);
						}else{
							_url=_url+"?"+getMeta("tbkjx_dataversion");
						}
						console.log(_url);
						fetch(_url)
							.then(response=>response.json())
							.then(json=>{
								chrome.tabs.sendMessage(sender.tab.id,{type:"data",value:json});
							})
					})
				// =======================

				// let _date=new Date();
				// _url=_url+"?"+_date.getFullYear()+((_date.getMonth()+1)<10?("0"+(_date.getMonth()+1)):(_date.getMonth()+1))+(_date.getDate()<10?("0"+_date.getDate()):_date.getDate())
				// fetch(_url)
				// 	.then(response=>response.json())
				// 	.then(json=>{
				// 		chrome.tabs.sendMessage(sender.tab.id,{type:"data",value:json});
				// 	})
			},
			itemOpen:function(message,sender,sendResponse){
				let _URL=message.value,
					_Target=config.apps[message.app].n_optype,
					_Index=sub.getIndex(config.apps[message.app].n_position,"new")[0],
					_Pin=config.apps[message.app].n_pin;
				sub.open(_URL,_Target,_Index,_Pin);
			}
		},
		notepad:{
			get:async function(message,sender,sendResponse){
				let db=await sub.IDB.DBGet("notepad"),
					data;
				if(db.version<2){
					db.close();
					data=await sub.IDB.initApps("notepad");
				}else{
					data=await sub.IDB.itemGet(db,"note",0);
				}
					console.log(data)
				if(data){
					console.log("get")
					message.type="appsListener_get";
					message.data=data;
					chrome.tabs.sendMessage(sender.tab.id,message);	
				}
			},
			set:async function(message,sender,sendResponse){
				let db=await sub.IDB.DBGet("notepad");
					db=await sub.IDB.itemModify(db,"note",message.value.data.id,message.value.data);
			}
		},
		shorturl:{
			getURL:async function(message,sender,sendResponse){
				chrome.tabs.sendMessage(sender.tab.id,{type:"err",app:"shorturl",value:"disabled"});
			}
		}
	},
	IDB:{
		initApps:function(appname){
			return new Promise((resolve,reject)=>{
				let db;
				switch(appname){
					case"homepage":
						(async function(){
							db=await sub.IDB.DBUpgrade(appname,2);
							db=await sub.IDB.DBInit(db,"bingimg","id");
							db=await sub.IDB.itemSet(db,"bingimg",{
								id:0,
								imageURL:"",
								copyrightString:"",
								copyrightURL:""
							});
							resolve(db);
						})()
						break;
					case"notepad":
						(async function(){
							db=await sub.IDB.DBUpgrade(appname,2);
							db=await sub.IDB.DBInit(db,"note","id");
							db=await sub.IDB.itemSet(db,"note",{
								id:0,
								item:[
									{
										title:sub.getI18n("notepad_defalut_title"),
										content:sub.getI18n("notepad_defalut_content")
									}
								]
							});
							resolve(db);
						})()
						break;
				}				
			})
		},
		itemDel:function(db,storeName,key){
			return new Promise((resolve,reject)=>{
				let request=db.transaction(storeName,"readwrite").objectStore(storeName).delete(key);
				request.onerror=reject;
				request.onsuccess=function(e){
					resolve(e.target.result);
				}
			})
		},
		itemModify:function(db,storeName,key,newData){
			return new Promise(async (resolve,reject)=>{
				let request=db.transaction(storeName,"readonly").objectStore(storeName).get(key);
				request.onerror=reject;
				request.onsuccess=function(e){
					if(e.target.result){
						let _request=db.transaction(storeName,"readwrite").objectStore(storeName).put(newData);
						_request.onerror=reject;
						_request.onsuccess=function(e){
							resolve(newData);
						}
					}else{
						reject("err");
					}
				}
			})
		},
		itemGet:function(db,storeName,key){
			if(key==null){return;}
			return new Promise((resolve,reject)=>{
				let request=db.transaction(storeName,"readonly").objectStore(storeName).get(key);
					request.onerror=reject;
					request.onsuccess=function(e){
						console.log(e.target);
						resolve(e.target.result);
					}
			});
		},
		itemSet:function(db,storeName,data/*object,{xx:"xx",...}*/){
			return new Promise((resolve,reject)=>{
				let request=db.transaction(storeName,"readwrite").objectStore(storeName).add(data);
				request.onerror=reject;
				request.onsuccess=function(e){
					console.log(e.target);
					resolve(data);
				}
			})
		},
		DBInit:function(db,storeName/*string*/,keyPath/*string*//*,indexarray,[{xx:"xx"},...]*/){
			return new Promise((resolve,reject)=>{
				let store=db.createObjectStore(storeName,{keyPath:keyPath});
				store.transaction.onerror=reject;
				store.transaction.oncomplete=function(e){
					resolve(e.target.db);
				}
			})
		},
		DBUpgrade:function(dbname,ver){
			ver=ver||1;
			return new Promise((resolve,reject)=>{
				let request=indexedDB.open(dbname,ver);
				request.onerror=reject;
				request.onupgradeneeded=function(e){
					resolve(e.target.result);
				};
			})
		},
		DBGet:function(dbname){
			return new Promise((resolve,reject)=>{
				const request=indexedDB.open(dbname);
				request.onerror=reject;
				request.onsuccess=function(e){
					let db=e.target.result;
					console.log(db.name);
					resolve(db);
				}
			})
		}
	}
}

chrome.action.onClicked.addListener(function(tab){
	ensureReady().then(function(){
		if(config.icon.settings.type=="back"){
			//sub.extID=chrome.runtime.id?chrome.runtime.id:null;
			var theConf=config.icon.actions[0];
			sub.theConf=theConf;
			sub.initCurrent(null,sub.theConf);
		}else{
			chrome.tabs.query({active:true,currentWindow:true},function(tabs){
				sub.curTab=tabs[0];
				if(sub.curTab&&sub.curTab.url&&(sub.curTab.url.indexOf("http://")==0||sub.curTab.url.indexOf("https://")==0||sub.curTab.url.indexOf("file://")==0)){
					chrome.tabs.sendMessage(tabs[0].id,{type:"icon"},function(response){
						if(chrome.runtime.lastError){
							return;
						}
						if(response&&response.type=="action_icon"){
							sub.message=response;
							sub.extID=chrome.runtime.id?chrome.runtime.id:null;
							var theConf=config.icon.actions[0];
							sub.theConf=theConf;
							sub.initCurrent(null,sub.theConf);
							console.log(sub.message)
						}
					});
				}
			})
		}
	});
})

chrome.tabs.onActivated.addListener(function(info){
	ensureReady().then(function(){
		sub.handleEvent.onTabsActivated(info);
	});
});

chrome.storage.onChanged.addListener(function(changes,areaName){
	if(areaName==="local"&&changes._su_meta&&changes._su_meta.newValue&&typeof changes._su_meta.newValue==="object"){
		swMeta=changes._su_meta.newValue;
	}
});

if(chrome.alarms){
	chrome.alarms.onAlarm.addListener(function(alarm){
		if(!alarm||!alarm.name||alarm.name.indexOf("su_autoreload_")!==0){return;}
		var tabId=parseInt(alarm.name.substr("su_autoreload_".length),10);
		if(isNaN(tabId)){return;}
		ensureReady().then(function(){
			var entry=sub.cons.autoreload&&sub.cons.autoreload[tabId];
			if(!entry){
				chrome.alarms.clear(alarm.name,function(){void chrome.runtime.lastError;});
				return;
			}
			if(autoreloadTimers[tabId]&&autoreloadTimers[tabId].timer){
				return;
			}
			chrome.tabs.get(tabId,function(tab){
				if(chrome.runtime.lastError||!tab){
					sub.apps.autoreload.clear(null,null,null,tabId);
					return;
				}
				chrome.tabs.reload(tabId,{bypassCache:!!entry.bypassCache},function(){void chrome.runtime.lastError;});
				entry.nextReloadAt=Date.now()+entry.interval*1000;
				entry.timeRemain=entry.interval;
				saveSessionState("_su_autoreload",sub.cons.autoreload);
			});
		});
	});
}

if(!chrome.runtime.getPlatformInfo){}
else{
	ensureReady().then(function(){
		chrome.runtime.getPlatformInfo(function(info){
			sub.cons.os=info.os;
			sub.checkMouseup();
		});
	});
}

if(!chrome.runtime.onInstalled){}
else{
	chrome.runtime.onInstalled.addListener(function(details){
		console.log(details.reason);
		ensureReady().then(function(){
			chrome.windows.getAll({populate:true},function(windows){
				for(var i=0;i<windows.length;i++){
					for(var ii=0;ii<windows[i].tabs.length;ii++){
						if(sub.isInjectable(windows[i].tabs[ii].url)){
							execScript(windows[i].tabs[ii].id,{files:["js/event.js"],allFrames:true});
						}
					}
				}
			})
			if(details.reason=="install"){
				chrome.tabs.create({url:chrome.runtime.getURL("html/options.html")});
			}
			if(details.reason=="update"){
				chrome.storage.sync.get(function(items){
					if(devMode||(items.general&&items.general.settings.notif)){
						var notif={
					        type:"list",
					        title:sub.getI18n("notif_title_update"),
					        message:"",
					        iconUrl: "icon.png",
					        items: [],
					        buttons:[
								{title:sub.getI18n("notif_btn_open"),iconUrl:"image/open.svg"},
								{title:/*chrome.i18n.getMessage*/sub.getI18n("review"),iconUrl:"image/star.svg"}
							]
						}
						fetch(chrome.runtime.getURL("change.log"))
							.then(function(resp){return resp.json();})
							.then(function(items){
								for(var i=0;i<items.log[0].content.length;i++){
									notif.items.push({title:i+1+". ",message:items.log[0].content[i]});
								}
								chrome.notifications.create("",notif,function(){void chrome.runtime.lastError;});
							})
							.catch(function(err){console.log(err);});
					}
				})		
			}
		});
	})
}

if(!chrome.notifications){}
else{
	console.log("ssss")
	chrome.notifications.onClicked.addListener(function(id){
		ensureReady().then(function(){
			setMeta("showlog","true");
			chrome.tabs.create({url:chrome.runtime.getURL("html/options.html")});
		});
	})
	chrome.notifications.onButtonClicked.addListener(function(id,index){
		switch(index){
			case 0:
				chrome.tabs.create({url:chrome.runtime.getURL("html/options.html")});
				break;
			case 1:
				chrome.tabs.create({url:"https://chrome.google.com/webstore/detail/"+chrome.runtime.id+"?hl="+navigator.language});
				break;
		}
	})	
}

chrome.contextMenus.onClicked.addListener(function(info,tab){
	ensureReady().then(function(){
		sub.CTMclick(info,tab);
	});
})
chrome.tabs.onUpdated.addListener(function(tabId,changeInfo,tab){
	ensureReady().then(function(){
		sub.setIcon("normal",tabId,changeInfo,tab);
		if(changeInfo.status=="complete"){
			if(tab&&tab.url&&(tab.url.indexOf("http://")==0||tab.url.indexOf("https://")==0||tab.url.indexOf("file://")==0)){
				chrome.tabs.sendMessage(tabId,{type:"status"},function(response){
					if(chrome.runtime.lastError){
						sub.setIcon("warning",tabId,changeInfo,tab);
						return;
					}
					if(!response){
						sub.setIcon("warning",tabId,changeInfo,tab);
					}
				});
			}
		}

		// get factor for action zoom
		chrome.tabs.getZoom(tabId,function(zoomFactor){
			if(chrome.runtime.lastError){
				return;
			}
			if(!sub.temp.zoom[tabId]){
				sub.temp.zoom[tabId]=zoomFactor;
			}else{
				sub.temp.zoom[tabId]=zoomFactor;
			}
		})
	});
})
chrome.tabs.onRemoved.addListener(function(tabId){
	ensureReady().then(function(){
		sub.apps.autoreload.clear(null,null,null,tabId);
	});
	//(sub.cons.autoreload&&sub.cons.autoreload[tabId])?window.clearInterval(sub.cons.autoreload[tabId]):null;
})
chrome.runtime.onMessageExternal.addListener(function(message,sender,sendResponse){
	if(message&&message.target==="offscreen"){return;}
	if(!configReady){
		ensureReady().then(function(){
			sub.funOnMessage(message,sender,sendResponse);
		});
		return true;
	}
	return sub.funOnMessage(message,sender,sendResponse);
})
chrome.runtime.onMessage.addListener(function(message,sender,sendResponse) {
	if(message&&message.target==="offscreen"){return;}
	if(!configReady){
		ensureReady().then(function(){
			sub.funOnMessage(message,sender,sendResponse);
		});
		return true;
	}
	return sub.funOnMessage(message,sender,sendResponse);
});
chrome.runtime.onConnect.addListener(function(port) {
	switch(port.name){
		case"fn_copyimg":
			port.onMessage.addListener(async function(msg){
				await ensureReady();
				try{
					var imgResp=await fetch(sub.message.selEle.img);
					var imgBlob=await imgResp.blob();
					var dataUrl=await blobToDataUrl(imgBlob);
					console.log(dataUrl);
					port.postMessage(dataUrl);
				}catch(e){
					console.log(e);
				}
			})
			break;
	}
});
ensureReady().then(function(){
	//browsersettings
	if(chrome.browserSettings&&chrome.browserSettings.contextMenuShowEvent){
		browser.browserSettings.contextMenuShowEvent.set({value:"mouseup"});
		config.general.linux.cancelmenu=false;
		sub.saveConf();
	}else if(browserType=="fx"&&(getMeta("flag_mouseup")==null)&&(sub.cons.os=="linux"||sub.cons.os=="mac")){
		sub.checkPermission(["browserSettings"],null,null,sub.getI18n("perdes_browsersettings"));
		setMeta("flag_mouseup","true");
	}
});

console.log("end")
