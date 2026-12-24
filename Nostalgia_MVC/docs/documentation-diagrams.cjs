const {createCanvas}=require('@napi-rs/canvas');
const navy='#142B4A', teal='#13A6A0', orange='#F58220', pale='#EEF4F8', gray='#667085';
function base(){
  const c=createCanvas(1200,680), g=c.getContext('2d');
  g.fillStyle='#ffffff';g.fillRect(0,0,1200,680);
  return {c,g};
}
function box(g,x,y,w,h,title,sub='',accent=teal){
  g.fillStyle=pale;g.strokeStyle=accent;g.lineWidth=3;
  g.beginPath();g.roundRect(x,y,w,h,14);g.fill();g.stroke();
  g.fillStyle=navy;g.textAlign='center';g.font='bold 25px Arial';g.fillText(title,x+w/2,y+(sub?38:h/2+8));
  if(sub){g.fillStyle=gray;g.font='19px Arial';g.fillText(sub,x+w/2,y+66);}
}
function arrow(g,x,y,X,Y,color=teal){
  const a=Math.atan2(Y-y,X-x);g.strokeStyle=color;g.fillStyle=color;g.lineWidth=3;
  g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();
  g.beginPath();g.moveTo(X,Y);g.lineTo(X-13*Math.cos(a-.45),Y-13*Math.sin(a-.45));g.lineTo(X-13*Math.cos(a+.45),Y-13*Math.sin(a+.45));g.closePath();g.fill();
}
const out=[];
{
 const {c,g}=base();
 box(g,360,25,480,90,'Browser','Razor views · JavaScript');
 arrow(g,600,115,600,163);
 box(g,360,163,480,90,'ASP.NET Core MVC','API controllers · Identity');
 arrow(g,600,253,600,301);
 box(g,360,301,480,90,'Domain services','Orders · auctions · delivery');
 arrow(g,360,345,205,345);box(g,15,300,190,90,'Workers','Email · auctions');
 arrow(g,840,345,970,345);box(g,970,300,215,90,'AI service','Ollama');
 arrow(g,600,391,600,460);box(g,360,460,480,100,'SQL Server','EF Core · application records');
 out.push(['System architecture',c,'The browser communicates with MVC controllers and domain services. EF Core persists data in SQL Server, while workers and the local AI service support background and conversational tasks.']);
}
{
 const {c,g}=base();
 const rows=[['Buyer','Browse · bid · order · confirm receipt'],['Seller','Submit listing · arrange pickup · prepare'],['Courier','Accept offer · verify pickup · deliver'],['Administrator','Review listings · manage accounts · monitor operations']];
 rows.forEach(([a,b],i)=>{let y=28+i*150;box(g,24,y,250,90,a);arrow(g,274,y+45,345,y+45);box(g,345,y,830,90,b,'Authorized marketplace actions',i===3?orange:teal);});
 out.push(['Use case overview',c,'Each role accesses a different set of actions. A member may act as both buyer and seller, subject to ownership rules.']);
}
{
 const {c,g}=base();
 const steps=['Order confirmed','Pickup details saved','Seller starts preparation','Courier accepts offer','Pickup code verified','Delivery recorded','Buyer confirms receipt','Order completed'];
 steps.forEach((v,i)=>{const row=Math.floor(i/2), col=i%2;box(g,35+col*615,18+row*155,515,88,v,'',i===7?orange:teal);});
 for(let i=0;i<7;i++){let row=Math.floor(i/2),col=i%2;if(!col)arrow(g,550,62+row*155,650,62+row*155);else {g.strokeStyle=teal;g.lineWidth=3;g.beginPath();g.moveTo(907,106+row*155);g.lineTo(907,125+row*155);g.lineTo(14,125+row*155);g.lineTo(14,217+row*155);g.lineTo(35,217+row*155);g.stroke();arrow(g,14,217+row*155,35,217+row*155);}}
 out.push(['Order activity flow',c,'This is the normal successful path. Each transition is subject to server-side eligibility checks.']);
}
{
 const {c,g}=base();
 const cols=[135,440,745,1050], names=['Seller','MVC API','Delivery service','Database'];
 cols.forEach((x,i)=>{box(g,x-112,20,224,72,names[i]);g.setLineDash([8,8]);g.strokeStyle=gray;g.beginPath();g.moveTo(x,92);g.lineTo(x,640);g.stroke();g.setLineDash([]);});
 const msgs=[[0,1,'Save pickup details'],[1,2,'Validate request'],[2,3,'Persist details'],[3,2,'Saved'],[2,1,'Return result'],[1,0,'Show status']];
 msgs.forEach(([a,b,t],i)=>{let y=145+i*83;arrow(g,cols[a],y,cols[b],y,b<a?orange:teal);g.fillStyle=navy;g.font='20px Arial';g.textAlign='center';g.fillText(t,(cols[a]+cols[b])/2,y-10);});
 out.push(['Pickup details sequence',c,'The seller submits pickup information. The API and service validate and persist it before the interface receives the result.']);
}
{
 const {c,g}=base();
 box(g,25,30,290,90,'User','Buyer / seller');box(g,460,30,290,90,'Listing','SellerId · CategoryId');box(g,885,30,290,90,'Category');
 arrow(g,315,75,460,75);arrow(g,750,75,885,75);g.fillStyle=gray;g.font='18px Arial';g.textAlign='center';g.fillText('1 : many',387,61);g.fillText('many : 1',818,61);
 box(g,25,275,290,90,'Auction','ListingId');box(g,460,275,290,90,'Order','ListingId · BuyerId');box(g,885,275,290,90,'Bid','AuctionId · BidderId');
 arrow(g,600,120,600,275);arrow(g,460,104,170,275);arrow(g,315,320,885,320,orange);
 box(g,460,500,290,90,'Delivery','OrderId');box(g,885,500,290,90,'Payment','OrderId');
 arrow(g,565,365,565,500);arrow(g,750,345,1000,500);
 out.push(['Core data relationships',c,'The conceptual map highlights listing, auction, order and fulfillment records. An auction may contain many bids. Orders link to delivery and payment records.']);
}
module.exports=out.map(([title,c,caption])=>({title,data:c.toBuffer('image/png'),caption}));
