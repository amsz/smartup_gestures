var fn_np={
	init:function(){
		chrome.runtime.sendMessage({type:"getappconf",apptype:"next"},function(response){
			if(!response||!response.keywds){return;}
			fn_np.getURL(response.keywds);
		});
	},
	getURL:function(keywds){
		var theURL="";
		var lnks=document.querySelectorAll("a");
		for(var i=lnks.length-1;i>0;i--){
			if(keywds.includes(lnks[i].innerText)){
				theURL=lnks[i].href;
				break;
			}
			if(keywds.includes(lnks[i].id)){
				theURL=lnks[i].href;
				break;
			}
			for(var ii=0;ii<lnks[i].classList.length;ii++){
				if(keywds.includes(lnks[i].classList[ii])){
					theURL=lnks[i].href;
					break;
				}
			}
			if(keywds.includes(lnks[i].rel)){
				theURL=lnks[i].href;
				break;
			}
			if(keywds.includes(lnks[i].title)){
				theURL=lnks[i].href;
				break;
			}
			if(theURL){break;}
		}
		if(!theURL){
			var spans=document.querySelectorAll("span");
			for(var i=spans.length-1;i>0;i--){
				if(keywds.includes(spans[i].innerText)){
					theURL=spans[i].parentNode.href;
					break;
				}
			}
		}

		chrome.runtime.sendMessage({type:"action_np",url:theURL,name:"next",npok:true},function(response){});
	}
};
fn_np.init();
