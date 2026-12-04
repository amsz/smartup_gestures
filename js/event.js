if(typeof sue!=="undefined"&&sue&&typeof sue.teardown==="function"){
	sue.teardown();
}
var editMode,editDirect,browserType="cr";
var config={};
var devMode,
	extDisable=false,
	appType={},
	extID=(typeof chrome!=="undefined"&&chrome.runtime&&chrome.runtime.id)?chrome.runtime.id:"";

var sue={
	isContextValid:function(){
		return !!(typeof chrome!=="undefined"&&chrome.runtime&&chrome.runtime.id);
	},
	_initialized:false,
	_initializing:false,
	_retryTimer:null,
	_onPageShow:null,
	teardown:function(){
		sue.clearUI();
		extDisable=true;
		sue._initialized=false;
		sue._initializing=false;
		if(sue._retryTimer){
			window.clearTimeout(sue._retryTimer);
			sue._retryTimer=null;
		}
		try{
			document.removeEventListener("touchstart",sue.handleEvent,{passive:true});
			document.removeEventListener("touchmove",sue.handleEvent,{passive:true});
			document.removeEventListener("touchend",sue.handleEvent,{passive:true});
			document.removeEventListener("mousedown",sue.handleEvent,false);
			document.removeEventListener("mouseup",sue.handleEvent,false);
			window.removeEventListener("contextmenu",sue.handleEvent,true);
			document.removeEventListener("click",sue.handleEvent,false);
			window.removeEventListener("dragstart",sue.handleEvent,true);
			window.removeEventListener("dragover",sue.handleEvent,true);
			window.removeEventListener("dragend",sue.handleEvent,true);
			window.removeEventListener("keydown",sue.handleEvent,false);
			window.removeEventListener("wheel",sue.handleEvent,{passive:true});
			window.removeEventListener("dblclick",sue.handleEvent,false);
			if(sue._onPageShow){
				window.removeEventListener("pageshow",sue._onPageShow,false);
			}
		}catch(err){}
	},
	safeSendMessage:function(msg,cb,onError){
		if(!sue.isContextValid()){sue.teardown();return;}
		try{
			chrome.runtime.sendMessage(extID,msg,function(response){
				if(!sue.isContextValid()){sue.teardown();return;}
				if(chrome.runtime.lastError){
					if(typeof onError==="function"){onError(chrome.runtime.lastError);}
					return;
				}
				if(typeof cb==="function"){cb(response);}
			});
		}catch(err){
			sue.teardown();
		}
	},
	bootstrapConfig:function(attempt){
		if(!sue.isContextValid()||extDisable||sue._initialized||sue._initializing){return;}
		var retryDelays=[100,300,600,1200];
		var currentAttempt=typeof attempt==="number"?attempt:0;
		sue._initializing=true;
		var scheduleRetry=function(){
			sue._initializing=false;
			if(!sue.isContextValid()||extDisable||sue._initialized){return;}
			if(currentAttempt<retryDelays.length){
				if(sue._retryTimer){window.clearTimeout(sue._retryTimer);}
				sue._retryTimer=window.setTimeout(function(){
					sue._retryTimer=null;
					sue.bootstrapConfig(currentAttempt+1);
				},retryDelays[currentAttempt]);
			}
		};
		sue.safeSendMessage({type:"evt_getconf"},function(response){
			sue._initializing=false;
			if(!response||!response.config){
				scheduleRetry();
				return;
			}
			config=response.config;
			devMode=response.devMode;
			sue.cons.os=response.os;
			sue._initialized=true;
			sue.init();
		},scheduleRetry);
	},
	safeGetURL:function(path){
		if(!sue.isContextValid()){sue.teardown();return "";}
		try{
			return chrome.runtime.getURL(path);
		}catch(err){
			sue.teardown();
			return "";
		}
	},
	safeGetSelection:function(){
		var sel=window.getSelection&&window.getSelection();
		return sel?sel.toString():"";
	},
	cons:{
		fix_linux_value:false,
		fix_linux_timer:null,
		os:"win",
		drginbox:true
	},
	apps:{
		enable:false,
	},
	resetConsoleLog:function(){
		if(devMode){

		}else{
			console.log=function(){return;}
		}
	},
	init:function(){
		if(!devMode){console.log=function(){return;}}
		var exclusionCheck=function(type){
			var _conf=config.general.exclusion[type];
			var _url=document.URL;
			for(var i=0;i<_conf.length;i++){
				console.log(_conf[i])
				if(sue.exclusionMatch(_conf[i],_url)){
					console.log("match")
					if(type=="black"){
						return true;
					}else{
						return false;
					}
				}
			}
			return type=="black"?false:true;
		}
		if(config.general.exclusion&&config.general.exclusion.exclusion){
			if(exclusionCheck(config.general.exclusion.exclusiontype)){
				console.log("dddd")
				return;
			}
		}
		sue.initHandle();
		sue.uistyle={};
		sue.uistyle.mges=[];
		var _uimges=["direct","tip","note"];
		for(var i=0;i<_uimges.length;i++){
			if(config.mges.ui[_uimges[i]].enable){
				sue.uistyle.mges.push(config.mges.ui[_uimges[i]].style);
			}else{
				sue.uistyle.mges.push("none");
			}
		}
	},
	initHandle:function(){
		if(config.general.fnswitch.fntouch){
			document.addEventListener("touchstart",this.handleEvent,{passive:true});
			document.addEventListener("touchmove",this.handleEvent,{passive:true});
			document.addEventListener("touchend",this.handleEvent,{passive:true});
		}
		if(config.general.fnswitch.fnmges||config.general.fnswitch.fnrges||config.general.fnswitch.fnwges){
			document.addEventListener("mousedown",this.handleEvent,false);
			document.addEventListener("mouseup",this.handleEvent,false);
			window.addEventListener("contextmenu",this.handleEvent,true);
		}
		if(config.general.fnswitch.fndrg||config.general.fnswitch.fnsdrg){
			window.addEventListener("dragstart",this.handleEvent,true);
			window.addEventListener("dragover",this.handleEvent,true);
			window.addEventListener("dragend",this.handleEvent,true);
		}
		if(config.general.settings.esc){
			window.addEventListener("keydown",this.handleEvent,false);
		}
		if(config.general.fnswitch.fnrges||config.drg.settings.clickcancel){
			document.addEventListener("click",this.handleEvent,false);
		}
		if(config.general.fnswitch.fnwges){
			window.addEventListener("wheel",this.handleEvent,{passive:true});
		}
		if(config.general.fnswitch.fndca){
			window.addEventListener("dblclick",this.handleEvent,false);
		}
	},
	_moveBound:false,
	bindMove:function(){
		if(!sue._moveBound){
			document.addEventListener("mousemove",sue.handleEvent,{passive:true});
			sue._moveBound=true;
		}
	},
	unbindMove:function(){
		if(sue._moveBound){
			document.removeEventListener("mousemove",sue.handleEvent,{passive:true});
			sue._moveBound=false;
		}
	},
	handleEvent:function(e){
		if(!sue.isContextValid()){sue.teardown();return;}
		switch(e.type){
			case"touchstart":
				if(!config.general.fnswitch.fntouch){return;}
				if(e.touches.length!=1){
					sue.drawing?sue.clearUI():null;
					break;
				}else{
					sue.lineDrawReady_touch(e,"touch");
				}
				break;
			case"touchmove":
				if(sue.drawing&&e.touches.length==1){
					sue.touchMove(e);
				}else{
					sue.clearUI();
				}
				break;
			case"touchend":
				sue.touchEnd(e);
				break;
			case"wheel":
				if(!extDisable&&config.general.fnswitch.fnwges&&(e.buttons==1||e.buttons==2)){
					sue.inWges=true;
					sue.clearUI();//clear mouse gesture
					var sendValue={
						button:e.button,
						buttons:e.buttons,
						wheelDelta:e.deltaY
					}

					sue.safeSendMessage({type:"action_wges",sendValue:sendValue,selEle:sue.selEle});
					// e.preventDefault();
				}
				break;
			case"click":
				if(sue.inRges){
					e.preventDefault();
					sue.inRges=false;
				}
				if(sue.inWges){
					e.preventDefault();
					sue.inWges=false;
				}
				if(sue.inDrg&&config.drg.settings.clickcancel){console.log("cancel");sue.break=true;sue.stopMges(e);}
				break;
			case"keydown":
				// console.log(e.keyCode);
				if(!editMode&&config.general.fnswitch.fnksa){
					sue.ksa.action(e);
				}
				if(e.keyCode==27){
					sue.break=true;
					sue.stopMges(e);
				}
				break;
			case"mousedown":
				if(!extDisable
					&&config.general.fnswitch.fnmges
					&&e.buttons==config.mges.settings.model
					&&!e[config.mges.settings.holdkey+"Key"]){
						sue.lineDrawReady(e,"mges");
				}
				//fix rges mouseup bug
				if(!extDisable&&config.general.fnswitch.fnrges){
					console.log(e.buttons);
					sue.cons.rges_btn=e.button;
				}
				break;
			case"mouseup":
				if((e.button==1&&config.mges.settings.model==4)
					||(e.button==2&&e.button==config.mges.settings.model&&(config.general.linux.cancelmenu&&sue.cons.os!="win"))){
					if(sue._dirArray&&sue.drawing){
						sue.stopMges(e);
					}
					sue.clearUI();
					sue.drawing=false;
					sue._lastX=e.clientX;
					sue._lastY=e.clientY;
				}
				if(!extDisable&&config.general.fnswitch.fnrges&&(e.buttons==1||e.buttons==2)&&(e.button==0||e.button==2)){
					console.log(e.button+"/"+e.buttons+"/"+sue.cons.rges_btn)
					if(e.button!=sue.cons.rges_btn){break;}//fix mouseup bug
					sue.inRges=true;
					var sendValue={
						buttons:e.buttons
					}
					sue.safeSendMessage({type:"action_rges",sendValue:sendValue,selEle:sue.selEle});
				}
				break;
			case"contextmenu":
				var didGesture=false;
				if(config.general.linux.cancelmenu
					&&sue.cons.os!="win"){
						//fix mges
						if(config.general.fnswitch.fnmges&&!sue.cons.fix_linux_value&&config.mges.settings.model==2){
							didGesture=true;
							e.preventDefault();
						}

						//fix rges
						if(config.general.fnswitch.fnrges&&!sue.cons.fix_linux_value&&config.rges.actions[1].name!="none"){
							didGesture=true;
							e.preventDefault();
						}

						//fix wges
						if(config.general.fnswitch.fnwges&&!sue.cons.fix_linux_value&&!(config.wges.actions[2].name=="none"&&config.wges.settings[3].name=="none")){
							didGesture=true;
							e.preventDefault();
						}

						if(didGesture){
							e.stopPropagation();
						}
						sue.cons.fix_linux_value=true;
						window.clearTimeout(sue.cons.fix_linux_timer);
						sue.cons.fix_linux_timer=window.setTimeout(function(){sue.cons.fix_linux_value=false;},500)
						break;
				}else{//all for win
					if(sue._dirArray&&sue.drawing){
						didGesture=true;
						sue.stopMges(e);
					}
					if(sue.drawing&&config.mges.settings.model==2){
						//e.preventDefault();
						sue.clearUI();
						sue.drawing=false;
						sue._lastX=e.clientX;
						sue._lastY=e.clientY;					
					}

					//fix wges
					if(sue.inWges){
						didGesture=true;
						sue.inWges=false;
						e.preventDefault();
					}
					//fix rges
					if(sue.inRges){
						didGesture=true;
						sue.inRges=false;
						e.preventDefault();
					}
					//e.preventDefault();
				}
				//none popup menu by timeout
				if(config.general.settings.timeout_nomenu&&sue.timeout_nomenu){
					didGesture=true;
					sue.timeout_nomenu=false;
					e.preventDefault();
				}
				//fix switchtab by rges or wges
				if(sue.cons.switchtab&&sue.cons.switchtab.contextmenu){
					didGesture=true;
					e.preventDefault();
					sue.cons.switchtab.contextmenu=false;
				}
				if(didGesture){
					e.stopPropagation();
				}
				// fix context menu selected elements
				sue.selEle={};
				sue.selEle.txt=sue.safeGetSelection();
				sue.selEle.lnk=document.activeElement.href;
				sue.selEle.img=document.activeElement.src;
				sue.selEle.str=document.activeElement.text;
				// sue.startEle=e.target;
				
				break;
			case"mousemove":
				if(sue.drawing&&e.buttons==config.mges.settings.model){
					sue.lineDraw(e);
				}
				break;
			case"dragstart":
				if(!extDisable
					&&((config.general.fnswitch.fndrg&&!e[config.drg.settings.holdkey+"Key"])
										||(config.general.fnswitch.fnsdrg&&!e[config.sdrg.settings.holdkey+"Key"]))){
					sue.lineDrawReady(e,config.general.fnswitch.fndrg?"drg":"sdrg");
					
					sue.inDrg=true;
				}
				break;
			case"dragover":
				if(sue.drawing){
					sue.lineDraw(e,sue.drawType[0]);
					if(config[sue.drawType[0]].settings.drgcursor){
						e.dataTransfer.effectAllowed="move"
						e.dataTransfer.dropEffect="move";
						e.preventDefault();						
					}
					//drag to text box, cancel
					if(!sue.cons.drginbox&&config[sue.drawType[0]].settings.drgtobox&&e.target&&e.target.type&&(e.target.type=="textarea"||e.target.type=="text")){
						sue.break=true;
						sue.stopMges(e);
					}
				}
				break;
			case"dragend":
				if(sue.drawing&&!sue._dirArray&&(e.clientX||e.clientY)){
					sue.lineDraw(e,sue.drawType[0]);
				}
				if(sue._dirArray&&sue.drawing){
					sue.stopMges(e);
				}else if(sue.drawing){
					sue.clearUI();
				}
				sue.drawing=false;
				sue._lastX=e.clientX;
				sue._lastY=e.clientY;
				sue.inDrg=false;
				break;
			case"dblclick":
				console.log("sdf");
				if(!editMode){
					if(!config.dca.settings.box&&(e.target.tagName&&((e.target.tagName.toLowerCase()=="input"&&e.target.type=="text")||e.target.tagName.toLowerCase()=="textarea"))){
						console.log("ss")
						break;
					}
					if(config.dca.settings.confirm){
						var confirmMsg="";
						try{confirmMsg=sue.isContextValid()?chrome.i18n.getMessage("dca_confirmmessage"):"";}catch(err){}
						if(confirmMsg&&!window.confirm(confirmMsg)){break;}
					}
					if(config.dca.settings.selnothing&&sue.safeGetSelection().trim()!=""){
						break;
					}
					//cancel dca when on some elements: select, radio, button,
					if(e.target.tagName.toLowerCase()=="select"
						||e.target.tagName.toLowerCase()=="button"
						||(e.target.tagName.toLowerCase()=="input"&&e.target.type=="text")
						||(e.target.tagName.toLowerCase()=="input"&&e.target.type=="checkbox")
						||(e.target.tagName.toLowerCase()=="input"&&e.target.type=="radio")
						||(e.target.tagName.toLowerCase()=="input"&&e.target.type=="range")
						||(e.target.tagName.toLowerCase()=="input"&&e.target.type=="color")
						){
						break;
					}
					sue.safeSendMessage({type:"action_dca",sendValue:{},selEle:sue.selEle});
				}	
				break;
		}
	},
	exclusionMatch:(pattern,url)=>{
		var i=0,j=0,star=-1,match=0,m=url.length,n=pattern.length;
		while(i<m){
			if(j<n&&(pattern.charAt(j)==="?"||pattern.charAt(j)===url.charAt(i))){
				i++;j++;
			}else if(j<n&&pattern.charAt(j)==="*"){
				star=j++;match=i;
			}else if(star!==-1){
				j=star+1;i=++match;
			}else{
				return false;
			}
		}
		while(j<n&&pattern.charAt(j)==="*"){j++;}
		return j===n;
	},
	ksa:{
		timeout:null,
		keyArray:[],
		action:function(e){
			if(e.target.tagName.toLowerCase()=="input"
				||e.target.tagName.toLowerCase()=="textarea"
				||e.keyCode==16
				||e.keyCode==17
				||e.keyCode==18){
					return
			}
			sue.ksa.keyArray.push(e.keyCode)	
			var key={
				alt:e.altKey,
				shift:e.shiftKey,
				ctrl:e.ctrlKey,
				codes:sue.ksa.keyArray
			}
			for(var i=0;i<config.ksa.actions.length;i++){
				if(key.ctrl==config.ksa.actions[i].ctrl
					&&key.alt==config.ksa.actions[i].alt
					&&key.shift==config.ksa.actions[i].shift
					&&key.codes.toString()==config.ksa.actions[i].codes.toString()){
						var selEle={txt:sue.safeGetSelection()};
						sue.safeSendMessage({type:"action_ksa",selEle:selEle,id:i});
						break;
				}
			}
			// window.clearTimeout(sue.ksa.timeout);
			sue.ksa.timeout=window.setTimeout(function(){
				sue.ksa.keyArray=[];
			},config.ksa.settings.timeout)
		}
	},
	domCreate:function(edom,eele,einner,ecss,edata,etxt){
		var dom=document.createElement(edom);
		if(eele){
			for (var i = 0;i<eele.setName.length; i++) {
				if(eele.setName[i]=="for"){
					dom.setAttribute(eele.setName[i],eele.setValue[i]);
				}else if(eele.setName[i]=="checked"){
					eele.setValue[i]?dom.setAttribute(eele.setName[i],"checked"):null;
				}else{
					dom[eele.setName[i]]=eele.setValue[i];
				}
			}
		}
		if(einner){}
		if(ecss){
			dom.style.cssText+=ecss;
		}
		if(edata){
			for (var i = 0;i<edata.setName.length; i++) {
				dom.dataset[edata.setName[i]]=edata.setValue[i];
			}
		}
		if(etxt){
			dom.innerText=etxt;
		}
		return dom;
	},
	regURL:function(txt){
		var reg=/^((http|https|ftp):\/\/)?(\w(\:\w)?@)?([0-9a-z_-]+\.)*?([a-z0-9-]+\.[a-z]{2,6}(\.[a-z]{2})?(\:[0-9]{2,6})?)((\/[^?#<>\/\\*":]*)+(\?[^#]*)?(#.*)?)?$/i; 
		return reg.test(txt.trim());
	},
	lineDrawReady_touch:function(e,type){
		e=e.targetTouches?e.targetTouches[0]:e;

		sue._lastX=e.clientX;
		sue._lastY=e.clientY;
		sue._startX=e.clientX;
		sue._startY=e.clientY;
		sue._dirArray="";
		sue.drawing=true;

		sue.selEle={};
		sue.selEle.txt=sue.safeGetSelection();
		sue.selEle.lnk=e.href||e.target.href;
		sue.selEle.img=sue.selEle.img?sue.selEle.img:e.target.src;
		sue.selEle.str=e.target.innerText;
		sue.startEle=e.target;

		//txt to url
		if(config[type].settings.txttourl&&sue.regURL(sue.selEle.txt)){
			sue.selEle.lnk=sue.selEle.txt;
		}


		sue.window=window;
		sue.document=window.document.documentElement;
		sue.drawType=["touch","actions"];
		var _uiarray=["direct","tip","note","allaction"];
		for(var i=0;i<_uiarray.length;i++){
			if(config[sue.drawType[0]].ui&&config[sue.drawType[0]].ui[_uiarray[i]].enable){
				sue.UI(config[sue.drawType[0]].ui[_uiarray[i]].style);
			}
		}
	},
	touchMove:function(e){
		var x=e.targetTouches[0].clientX;
		var y=e.targetTouches[0].clientY;
		var dx=Math.abs(x-sue._lastX);
		var dy=Math.abs(y-sue._lastY);
		if(dx*dx+dy*dy<1){return;}
		if(sue._hasFollowUI){sue.uiPos(e,false);}
		(config[sue.drawType[0]].ui.line.enable||editMode)?sue.ui_line(e):null;
		if(dx<config.general.settings.minlength
			&&dy<config.general.settings.minlength){
			return;
		}

		var dir;
		dir=dx>dy?(x<sue._lastX?"L":"R"):(y<sue._lastY?"U":"D"); 	

		var lastDir=sue._dirArray.substr(sue._dirArray.length-1,1);
		if(dir!=lastDir){
			sue._dirArray+=dir;
			//show direct
			sue.drawType[0]!="sdrg"&&config[sue.drawType[0]].ui.direct.enable?sue.ui_direct(e):null;
			//get tip
			(config[sue.drawType[0]].ui.tip.enable||config[sue.drawType[0]].ui.note.enable)?sue.sendDir(sue._dirArray,"gettip",e):null;
		}
		//timeout
		if(config.general.settings.timeout){
			if(sue.timeout){window.clearTimeout(sue.timeout);sue.break=false;}
			sue.timeout=window.setTimeout(function(){
				sue.break=true;
				sue.clearUI();
			},config.general.settings.timeoutvalue)
		}
		sue._lastX=e.targetTouches[0].clientX;
		sue._lastY=e.targetTouches[0].clientY;
	},
	touchEnd:function(e){
		if(!sue._dirArray){return;}
		if(sue.break){
			sue.clearUI();
			sue.break=false;
			return;
		}
		sue.clearUI();
		if(editMode){
			editDirect=sue._dirArray;
			var getele=function(ele){
				if(ele.tagName.toLowerCase()=="smartup"&&ele.classList.contains("su_apps")){
					return ele;
				}else{
					return getele(ele.parentNode);
				}
			}
			var boxOBJ=getele(document.querySelector(".su_app_test"));
			boxOBJ.querySelector(".testbox").innerText=sue._dirArray;
		}else{
			sue.sendDir(sue._dirArray,"action",e);
		}	
		sue.drawing=false;
		if(sue.timeout){window.clearTimeout(sue.timeout);sue.break=false;}
		sue._dirArray="";
	},
	lineDrawReady:function(e,type){
		console.log("lineDrawReady");
		console.log(e.target)
		var rawTarget=e.target;
		var targetEl=rawTarget&&rawTarget.nodeType===3?rawTarget.parentElement:rawTarget;
		var linkEl=targetEl&&targetEl.closest?targetEl.closest("a[href]"):null;
		var imgEl=targetEl&&targetEl.tagName==="IMG"?targetEl:(targetEl&&targetEl.closest?targetEl.closest("img[src]"):null);
		//disable drag only for non-link/non-image custom draggable widgets
		if(config[type].settings.draggable&&!linkEl&&!imgEl&&targetEl&&targetEl.getAttribute&&targetEl.getAttribute("draggable")=="true"){return;}
		sue._lastX=e.clientX;
		sue._lastY=e.clientY;
		sue._startX=e.clientX;
		sue._startY=e.clientY;
		sue._dirArray="";
		sue.drawing=true;
		sue.cons.drginbox=false;//drag to box

		//timeout
		if(config.general.settings.timeout){
			if(sue.timeout){window.clearTimeout(sue.timeout);sue.break=false;}
			sue.timeout=window.setTimeout(function(){
				sue.break=true;
				sue.clearUI();
			},config.general.settings.timeoutvalue)
		}

		var selTxt=sue.safeGetSelection();
		sue.selEle={};
		if(type=="drg"||type=="sdrg"){
			if(rawTarget&&rawTarget.nodeType===3&&selTxt){
				sue.drawType=[type,"t"+type];
			}else if(imgEl&&imgEl.src){
				sue.drawType=[type,"i"+type];
				sue.selEle.img=imgEl.src;
				if(linkEl){sue.selEle.lnk=linkEl.href;}
			}else if(linkEl){
				if(config[type].settings.drgimg&&linkEl.firstElementChild&&linkEl.firstElementChild.nodeType==1&&linkEl.firstElementChild.src){
					sue.drawType=[type,"i"+type];
					sue.selEle.img=linkEl.firstElementChild.src;
					sue.selEle.lnk=linkEl.href;
				}else{
					sue.drawType=[type,"l"+type];
					sue.selEle.lnk=linkEl.href;
				}
			}else{
				var dtUrl="";
				if(e.dataTransfer&&e.dataTransfer.getData){
					try{
						var uriList=e.dataTransfer.getData("text/uri-list")||"";
						var lines=uriList.split(/\r?\n/);
						for(var li=0;li<lines.length;li++){
							var line=lines[li].trim();
							if(line&&line.charAt(0)!=="#"){dtUrl=line;break;}
						}
						if(!dtUrl){dtUrl=(e.dataTransfer.getData("URL")||"").trim();}
					}catch(err){}
				}
				if(dtUrl&&!selTxt){
					sue.drawType=[type,"l"+type];
					sue.selEle.lnk=dtUrl;
				}else{
					sue.drawType=[type,"t"+type];
				}
			}
			//enable drag in text box
			if(!config[type].settings.drgbox){
				if(e.button==0&&targetEl&&targetEl.tagName&&((targetEl.tagName.toLowerCase()=="input"&&targetEl.type=="text")||targetEl.tagName.toLowerCase()=="textarea")){
					sue.drawing=false;
				}
			}else{
				if(e.button==0&&targetEl&&targetEl.tagName&&((targetEl.tagName.toLowerCase()=="input"&&targetEl.type=="text")||targetEl.tagName.toLowerCase()=="textarea")){
					sue.cons.drginbox=true;
				}
			}
		}else if(type=="mges"){
			sue.drawType=["mges","actions"];
		}

		sue.selEle.txt=selTxt;
		sue.selEle.lnk=sue.selEle.lnk||e.href||(linkEl?linkEl.href:(targetEl?targetEl.href:undefined));
		sue.selEle.img=sue.selEle.img||(imgEl?imgEl.src:(targetEl?targetEl.src:undefined));
		sue.selEle.str=(linkEl?(linkEl.innerText||linkEl.textContent):(targetEl?(targetEl.innerText||targetEl.textContent):""))||"";
		sue.startEle=targetEl;

		//txt to url for mges
		if(type=="mges"&&config.mges.settings.txttourl&&sue.regURL(sue.selEle.txt)){
			sue.selEle.lnk=sue.selEle.txt;
		}

		//txt to url for drag
		if(type!="mges"&&((config.general.fnswitch.fnsdrg&&config.sdrg.settings.drgurl)||(config.general.fnswitch.fndrg&&config.drg.settings.drgurl))){
			if(sue.regURL(sue.selEle.txt)){
				sue.drawType=[type,"l"+type];
				sue.selEle.lnk=sue.selEle.txt;
			}
		}

		sue.window=window;
		sue.document=document.documentElement;

		//drag fn switch
		if(sue.drawType[1]==("t"+type)&&!config[type].settings.txt){
			sue.drawing=false;
		}
		if(sue.drawType[1]==("l"+type)&&!config[type].settings.lnk){
			sue.drawing=false;
		}
		if(sue.drawType[1]==("i"+type)&&!config[type].settings.img){
			sue.drawing=false;
		}
		if(!sue.drawing){return;}
		if(type=="mges"){sue.bindMove();}

		var _uiarray=["direct","tip","note","allaction"];
		for(var i=0;i<_uiarray.length;i++){
			if(config[sue.drawType[0]].ui&&config[sue.drawType[0]].ui[_uiarray[i]].enable){
				sue.UI(config[sue.drawType[0]].ui[_uiarray[i]].style);
			}
		}
		return
	},
	lineDraw:function(e,type){
		var x=e.clientX;
		var y=e.clientY;
		var dx=Math.abs(x-sue._lastX);
		var dy=Math.abs(y-sue._lastY);

		if(dx*dx+dy*dy<1){return;}
		if(sue._hasFollowUI){sue.uiPos(e,false);}
		sue.drawType[0]!="sdrg"&&(config[sue.drawType[0]].ui.line.enable||editMode)?sue.ui_line(e):null;
		if(dx<config.general.settings.minlength
			&&dy<config.general.settings.minlength){
			return;
		}

		var dir;
		if(sue.drawType[0]=="sdrg"){
			var dz=Math.sqrt(dx*dx+dy*dy);
			var angle=180/(Math.PI/Math.acos(dy/dz));

			if(angle<=22.5&&dx<dy&&y<sue._lastY){
				dir="U"
			}else if(angle<=22.5&&dx<dy&&y>sue._lastY){
				dir="D"
			}else if(angle>67.5&&angle<=90&&dx>dy&&x>sue._lastX){
				dir="R"
			}else if(angle>67.5&&angle<=90&&dx>dy&&x<sue._lastX){
				dir="L"
			}else if(angle>22.5&&angle<=67.5&&y<sue._lastY&&x<sue._lastX){
				dir="l"
			}else if(angle>22.5&&angle<=67.5&&y<sue._lastY&&x>sue._lastX){
				dir="u"
			}else if(angle>22.5&&angle<=67.5&&y>sue._lastY&&x>sue._lastX){
				dir="r"
			}else if(angle>22.5&&angle<=67.5&&y>sue._lastY&&x<sue._lastX){
				dir="d"
			}
		}else{
			dir=dx>dy?(x<sue._lastX?"L":"R"):(y<sue._lastY?"U":"D");    	
		}

		var lastDir=sue._dirArray.substr(sue._dirArray.length-1,1);
		if(dir!=lastDir){
			sue._dirArray+=dir;
			//show direct
			if(sue.drawType[0]!="sdrg"&&config[sue.drawType[0]].ui.direct.enable){
				sue.ui_direct(e);
				sue.uiPos(e,true);
			}
			//get tip
			sue.drawType[0]!="sdrg"&&(config[sue.drawType[0]].ui.tip.enable||config[sue.drawType[0]].ui.note.enable)?sue.sendDir(sue._dirArray,"gettip",e):null;
		}
		//timeout
		if(config.general.settings.timeout){
			if(sue.timeout){window.clearTimeout(sue.timeout);sue.break=false;}
			sue.timeout=window.setTimeout(function(){
				sue.break=true;
				sue.clearUI();
				sue.timeout_nomenu=true;
			},config.general.settings.timeoutvalue)
		}
		sue._lastX=e.clientX;
		sue._lastY=e.clientY;
	},
	_uiBoxes:{},
	_hasFollowUI:false,
	UI:function(style){
		var domui=sue._uiBoxes[style];
		if(!domui){
			domui=document.createElement("div");
			domui.dataset.suui="uibox";
			domui.dataset.sustyle=style;
			domui.style.cssText="position:fixed;text-align:right;z-index:"+parseInt((new Date())/1000)+";";
			let objStyle={
				"leftbottom":"left:0;bottom:0px;",
				"lefttop":"left:0;top:0px;",
				"righttop":"right:0;top:0px;",
				"hover":"right:0px;bottom:0;",
				"top":"top:0;",
				"ui_bottom":"bottom:0"
			};
			if(objStyle[style]){domui.style.cssText+=objStyle[style];}
			if(style==="follow"){sue._hasFollowUI=true;}
			sue._uiBoxes[style]=domui;
			sue.document.appendChild(domui);
		}
	},
	ui_line:function(e){
		if(!sue.svgdiv){
			var w=sue.window.innerWidth;
			var h=sue.window.innerHeight;
			var dpr=sue.window.devicePixelRatio||1;
			var svgdiv=this.svgdiv=document.createElement("div");
				svgdiv.dataset.suui="line";
				svgdiv.style.cssText+="position:fixed !important;left:0 !important;top:0 !important;display:block !important;"+
					"background:transparent !important;border:none !important;margin:0 !important;padding:0 !important;"+
					"pointer-events:none !important;transform:none !important;filter:none !important;"+
					"width:"+w+"px !important;"+
					"height:"+h+"px !important;"+
					"z-index:"+parseInt((new Date().getTime())/1000)+" !important;";
			var canvas=sue._lineCanvas=document.createElement("canvas");
				canvas.width=Math.max(1,Math.round(w*dpr));
				canvas.height=Math.max(1,Math.round(h*dpr));
				canvas.style.cssText="display:block !important;pointer-events:none !important;transform:none !important;"+
					"filter:none !important;margin:0 !important;padding:0 !important;border:none !important;"+
					"background:transparent !important;width:"+w+"px !important;height:"+h+"px !important;";
			var ctx=sue._lineCtx=canvas.getContext("2d");
			if(ctx){
				ctx.setTransform(dpr,0,0,dpr,0,0);
			}
			sue._lineW=w;
			sue._lineH=h;
			sue._linePoints=[];
			try{
				if(svgdiv.attachShadow){
					svgdiv.attachShadow({mode:"open"}).appendChild(canvas);
				}else{
					svgdiv.appendChild(canvas);
				}
			}catch(err){
				svgdiv.appendChild(canvas);
			}
			sue.document.appendChild(svgdiv);
		}
		e=e.targetTouches?e.targetTouches[0]:e;
		this.startX = e.clientX;
		this.startY = e.clientY;
		if(!sue._lineCtx){return;}
		var pts=sue._linePoints;
		if(pts.length>0&&pts[pts.length-1].x===this.startX&&pts[pts.length-1].y===this.startY){
			return;
		}
		pts.push({x:this.startX,y:this.startY});
		var ctx=sue._lineCtx;
		var lineConf=config[sue.drawType[0]].ui.line;
		ctx.clearRect(0,0,sue._lineW,sue._lineH);
		ctx.save();
		ctx.strokeStyle=lineConf.color;
		ctx.globalAlpha=lineConf.opacity/100;
		ctx.lineWidth=Number(lineConf.width)||1;
		ctx.lineCap="round";
		ctx.lineJoin="round";
		ctx.beginPath();
		if(pts.length===1){
			ctx.moveTo(pts[0].x,pts[0].y);
			ctx.lineTo(pts[0].x+0.01,pts[0].y+0.01);
		}else if(pts.length===2){
			ctx.moveTo(pts[0].x,pts[0].y);
			ctx.lineTo(pts[1].x,pts[1].y);
		}else{
			ctx.moveTo(pts[0].x,pts[0].y);
			for(var i=1;i<pts.length-1;i++){
				var xc=(pts[i].x+pts[i+1].x)/2;
				var yc=(pts[i].y+pts[i+1].y)/2;
				ctx.quadraticCurveTo(pts[i].x,pts[i].y,xc,yc);
			}
			ctx.lineTo(pts[pts.length-1].x,pts[pts.length-1].y);
		}
		ctx.stroke();
		ctx.restore();
	},
	ui_direct:function(e){
		if(!config[sue.drawType[0]].ui.direct.enable){return;}
		var uidom=sue._uiBoxes[config[sue.drawType[0]].ui.direct.style];
		if(!uidom){return;}
		var ui_dir=uidom.querySelector("div[data-suui=dir]");
		if(ui_dir){
			var _img=document.createElement("img");
				_img.src=sue.safeGetURL("image/direct.png");
				_img.style.cssText+="float:left;"
					+"height:"+config[sue.drawType[0]].ui.direct.width+"px;"
					+"transform:rotate(+"+sue.directimg(sue._dirArray[sue._dirArray.length-1])+");";
			ui_dir.appendChild(_img);
		}else{
			ui_dir=document.createElement("div");
			ui_dir.dataset.suui="dir";
			ui_dir.style.cssText+=
				"display:inline-block;text-align:center;border-radius:2px;padding:0 5px;"+
				"background-color:"+config[sue.drawType[0]].ui.direct.color+" !important;"+
				"opacity:"+config[sue.drawType[0]].ui.direct.opacity/100;
			ui_dir.appendChild(sue.domDir2(sue._dirArray[sue._dirArray.length-1]));
			uidom.appendChild(ui_dir);

			var _br=document.createElement("br");
				_br.style.cssText+="/*display:none;*/";
			uidom.appendChild(_br);
		}
	},
	ui_tip:function(confOBJ,e){
		if(!config[sue.drawType[0]].ui.tip.enable){return;}
		var uidom=sue._uiBoxes[config[sue.drawType[0]].ui.tip.style];
		if(!uidom){return;}
		var _dom=uidom?uidom.querySelector("div[data-suui=tip]"):null;
		if(!_dom){
			var _dom=document.createElement("div");
				_dom.dataset.suui="tip";
				_dom.style.cssText+="display:inline-block;padding:2px 5px 2px 5px;border-radius: 3px;font-family: arial,sans-serif !important;"
					+"background-color:"+config[sue.drawType[0]].ui.tip.bgcolor+";"
					+"color:"+config[sue.drawType[0]].ui.tip.color+";"
					+"font-size:"+config[sue.drawType[0]].ui.tip.width+"px;"
					+"opacity:"+config[sue.drawType[0]].ui.tip.opacity/100+";"
			uidom.appendChild(_dom);
			var _br=document.createElement("br");
				_br.style.cssText+="/*display:none;*/";
			uidom.appendChild(_br);
		}
		_dom.textContent="";
		if(confOBJ.tip){
			if(config[sue.drawType[0]].ui.tip.withdir){
				var _dir="";
				for(var i=0;i<sue._dirArray.length;i++){
					var _dir=sue.domCreate("img",{setName:["src"],setValue:[sue.safeGetURL("image/direct.png")]},null,"vertical-align: text-top;transform:rotate(+"+sue.directimg(sue._dirArray[i])+");height: "+config[sue.drawType[0]].ui.tip.width+"px;");
					_dom.appendChild(_dir);
				}
			}
			var _spanTip=sue.domCreate("span",null,null,null,null,confOBJ.tip);
			_dom.appendChild(_spanTip);
			_dom.style.cssText+="display:inline-block;";
		}else{
			_dom.style.cssText+="display:none;";
		}
	},
	ui_note:function(confOBJ,e){
		if(!config[sue.drawType[0]].ui.note.enable){return;}
		var uidom=sue._uiBoxes[config[sue.drawType[0]].ui.note.style];
		if(!uidom){return;}
		var _dom=uidom.querySelector("div[data-suui=note]");
		if(!_dom){
		    _dom=document.createElement("div");
			_dom.dataset.suui="note";
			_dom.style.cssText+="font-family: arial,sans-serif !important;font-style: italic;/*position:fixed;*/"+
			"color:"+config[sue.drawType[0]].ui.note.color+";"+
			"font-size:"+config[sue.drawType[0]].ui.note.width+"px;"+
			"opacity:"+config[sue.drawType[0]].ui.note.opacity/100+";"
			uidom.appendChild(_dom);
			var _br=document.createElement("br");
			uidom.appendChild(_br);
		}
		if(confOBJ.note&&confOBJ.note.type&&confOBJ.note.value){
			_dom.style.cssText+="display:inline-block;";
			_dom.innerText=confOBJ.note.value;
		}else{
			_dom.style.cssText+="display:none;";
			_dom.innerText="";
			return;
		}
	},
	ui_allaction:function(confOBJ,e){
		if(!config[sue.drawType[0]].ui.allaction.enable){return;}
		var uidom=sue._uiBoxes[config[sue.drawType[0]].ui.allaction.style];
		if(!uidom){return;}
			
		var _dom=uidom.querySelector("div[data-suui=allaction]");
		if(!_dom){
		    _dom=document.createElement("div");
			_dom.dataset.suui="allaction";
			_dom.style.cssText+="font-family: arial,sans-serif !important;text-align:left;padding: 5px 20px;border-radius: 2px;"
				+"color:"+config[sue.drawType[0]].ui.allaction.color+";"
				+"background-color:"+config[sue.drawType[0]].ui.allaction.bgcolor+";"
				+"font-size:"+config[sue.drawType[0]].ui.allaction.width+"px;"
				+"opacity:"+config[sue.drawType[0]].ui.allaction.opacity/100+";"
			uidom.appendChild(_dom);
		}
		_dom.textContent="";
		if(confOBJ.allaction&&confOBJ.allaction.length>0){
			for(var i=0;i<confOBJ.allaction.length;i++){
				var _allAction=sue.domCreate("div");
				for(var ii=0;ii<confOBJ.allaction[i].direct.length;ii++){
					var _img=sue.domCreate("img",{setName:["src"],setValue:[sue.safeGetURL("image/direct.png")]},null,"vertical-align: text-top;height:"+config[sue.drawType[0]].ui.allaction.width+"px;transform:rotate("+sue.directimg(confOBJ.allaction[i].direct[ii])+");");
					_allAction.appendChild(_img);
				}
				_allAction.appendChild(sue.domCreate("span",null,null,null,null,"  "+confOBJ.allaction[i].tip));
				_dom.appendChild(_allAction);
			}
			_dom.style.cssText+="display:inline-block;";
		}else{
			_dom.style.cssText+="display:none;";
		}
	},
	directimg:function(direct){
		var myDeg={L:"0deg",U:"90deg",R:"180deg",D:"270deg"};
		return myDeg[direct];
	},
	domDir2:function(img){
		var domimg=document.createElement("img");
			domimg.src=sue.safeGetURL("image/direct.png");
			domimg.style.cssText+="float:left;"
				+"height:"+config[sue.drawType[0]].ui.direct.width+"px;"
				+"vertical-align: text-top;"
				+"transform:rotate(+"+sue.directimg(img)+");";
		return domimg;
	},
	domDir:function(value){
		if(config[sue.drawType[0]].ui.tip.withdir){
			var domdir="";
			for(var i=0;i<sue._dirArray.length;i++){
				domdir+="<img src='"+sue.safeGetURL("image/direct.png")+"' style='/*float:left;display:block;margin-top:5px;*/"
					+"vertical-align: text-top;"
					+"transform:rotate(+"+sue.directimg(sue._dirArray[i])+");"
					+"height: "+config[sue.drawType[0]].ui.tip.width+"px;"
					+"'>"
			}
			return domdir;		
		}else{
			return "";
		}
	},
	uiPos:function(e,recalcStatic){
		e=e.targetTouches?e.targetTouches[0]:e;
		var boxes=sue._uiBoxes;
		for(var style in boxes){
			var dom=boxes[style];
			if(!dom){continue;}
			if(style==="follow"){
				dom.style.left=(e.clientX+10)+"px";
				dom.style.top=(e.clientY+30)+"px";
			}else if(recalcStatic){
				var w=(window.innerWidth-dom.offsetWidth)/2;
				var h=(window.innerHeight-dom.offsetHeight)/2;
				switch(style){
					case"center":
						dom.style.left=w+"px";
						dom.style.top=h+"px";
						break;
					case"top":
						dom.style.left=w+"px";
						dom.style.top="0px";
						break;
					case"ui_bottom":
						dom.style.left=w+"px";
						dom.style.bottom="-1px";
						break;
					case"left":
						dom.style.left="0px";
						dom.style.top=h+"px";
						break;
					case"right":
						dom.style.right="0px";
						dom.style.top=h+"px";
						break;
				}
			}
		}
	},
	clearUI:function(){
		sue.unbindMove();
		if(sue.svgdiv){
			sue.svgdiv.remove();
			sue.svgdiv=null;
			sue._lineCanvas=null;
			sue._lineCtx=null;
			sue._linePoints=null;
			sue.svgtag=null;
			sue.polyline=null;
		}
		for(var style in sue._uiBoxes){
			if(sue._uiBoxes[style]){sue._uiBoxes[style].remove();}
		}
		sue._uiBoxes={};
		sue._hasFollowUI=false;
		sue.drawing=false;
	},
	stopMges:function(e){
		console.log("stop")
		if(sue.break){
			sue.clearUI();
			sue.break=false;
			return;
		}
		sue.clearUI();
		if(editMode){
			editDirect=sue._dirArray;
			var getele=function(ele){
				if(ele.tagName.toLowerCase()=="smartup"&&ele.classList.contains("su_apps")){
					return ele;
				}else{
					return getele(ele.parentNode);
				}
			}
			var boxOBJ=getele(document.querySelector(".su_app_test"));
			boxOBJ.querySelector(".testbox").innerText=sue._dirArray;
		}else{
			sue.sendDir(sue._dirArray,"action",e);
		}
		
		if(sue.timeout){window.clearTimeout(sue.timeout);sue.break=false;}
		e.preventDefault();
		sue._dirArray="";
		sue.drawing=false;
	},
	sendDir:function(dir,dirType,e){
		var returnValue;
		sue.safeSendMessage({type:dirType,direct:dir,drawType:sue.drawType,selEle:sue.selEle},function(response){
  			returnValue=response;
  			sue.getedConf=returnValue;
  			if(!response){return false;}
  			switch(response.type){
  				case"tip":
  					sue.ui_tip(response,e);
  					sue.ui_note(response,e);
  					sue.ui_allaction(response,e);
  					sue.uiPos(e,true);
  					break;
  				case"action":
  					break;
  			}
		});
	}
}
if(sue.isContextValid()){
	chrome.runtime.onMessage.addListener(function(message,sender,sendResponse) {
		if(!sue.isContextValid()){sue.teardown();return;}
		console.log(message)
		if(message.type=="set_confirm"){
			var confirmMsg="";
			try{confirmMsg=chrome.i18n.getMessage("tip_closemulticonfirm");}catch(err){}
			if(confirmMsg&&confirm(confirmMsg)){
				sendResponse({type:message.type,message:true});
			}
		}
		if(message.type=="status"){
			if(!sue._initialized){
				sue.bootstrapConfig(0);
			}
			sendResponse({type:message.type,message:sue._initialized});
		}
		if(message.type=="icon"||message.type=="pop"){//icon action
			sue.selEle={};
			sue.selEle.txt=sue.safeGetSelection();
			console.log(sue.selEle)
			sendResponse({type:"action_"+message.type,selEle:sue.selEle});
		}
		if(message.type=="extdisable"){
			extDisable=true;
		}
		if(message.type=="setapptype"){
			appType[message.apptype]=true;
		}
		switch(message.type){
			case"fix_switchtab"://fix contextmenu from switchtab by rges or wges
				sue.cons.switchtab={};
				sue.cons.switchtab.contextmenu=true;
				sendResponse({type:message.type,message:true});
				break;
			case"actionPaste":
				if(sue.startEle&&typeof sue.startEle.value==="string"){
					sue.startEle.value+=message.value.paste;
				}
				break;
		}
	});
	sue._onPageShow=function(e){
		if(e&&e.persisted&&sue.isContextValid()&&!extDisable&&!sue._initialized){
			sue.bootstrapConfig(0);
		}
	};
	window.addEventListener("pageshow",sue._onPageShow,false);
	sue.bootstrapConfig(0);
}