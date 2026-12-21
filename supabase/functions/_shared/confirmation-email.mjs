const emailEscape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const confirmationDishDescriptions={
    'Winter squash soup':'Crème fraîche and crisp sage',
    'Smoked salmon and prawn mousse':'Baby gem lettuce and sourdough croûte',
    'Warm Asian duck salad':'Crisp noodles, plum and hoisin dressing',
    'Slow cooked blade of beef':'Creamed potatoes, savoy cabbage, mushrooms and braising jus',
    'Pan roasted salmon fillet':'Crushed new potatoes, fine green beans, lemon and chive cream sauce',
    'Falafel and polenta burger':'Charcoal burger bun, caramelised onions, spiced tomato relish, baby gem and wedges'
};
const confirmationDish=dish=>confirmationDishDescriptions[dish]?`${dish} — ${confirmationDishDescriptions[dish]}`:dish;

export function confirmationEmail({guests,song,manageUrl,deadline,amended=false}) {
    const title=amended?'Your RSVP has been updated':'Thank you for your RSVP';
    const intro=guests.some(g=>g.attendance==='accepted')
        ? 'We’re so pleased you can join us. Here’s a copy of your reply for your records.'
        : 'Thank you for letting us know. We’re sorry you can’t join us, and we’ll be thinking of you on the day.';
    const sections=guests.map(g=>{
        const accepted=g.attendance==='accepted';
        const lines=[accepted?'Attending'+(g.event==='evening'?' · Evening invitation':''):'Unable to attend'];
        if(accepted&&g.event==='day'){
            lines.push(`Starter: ${confirmationDish(g.starter)}`,`Main: ${confirmationDish(g.main)}`);
            if(g.age==='child')lines.push('Dessert: Ice cream');
            else lines.push('Trio of desserts:\n• Eton mess.\n• Warm chocolate brownie, golden syrup marshmallow, salted caramel sauce and orange salad.\n• Madagascan vanilla cheesecake, fresh summer berry compote.',`Wine: ${g.wine?.join(', ')||'None selected'}`);
        }
        if(accepted&&g.needs)lines.push(`Dietary requirements / other needs: ${g.needs}`);
        return {name:g.name,lines};
    });
    const changeHelp=`You can update your reply through ${deadline} (UK time). After that, please contact Nick or Belinda directly.`;
    const linkHelp='Keep this email and your link private. After making a change, use the new link in your latest confirmation email.';
    const text=`Nick & Belinda\n9 June 2027 · Eastington Park\n\n${title}\n\n${intro}\n\n${sections.map(s=>[s.name,...s.lines].join('\n')).join('\n\n')}${song?`\n\nSong suggestion: ${song}`:''}\n\nAmend your RSVP:\n${manageUrl}\n\n${changeHelp}\n${linkHelp}\n\nWith love,\nNick & Belinda`;
    const cards=sections.map(s=>`<tr><td style="padding:20px 0;border-bottom:1px solid #eee7dc;"><h3 style="margin:0 0 8px;font:normal 24px Georgia,serif;color:#26372c;">${emailEscape(s.name)}</h3>${s.lines.map((line,index)=>`<p style="margin:0 0 6px;${index===0?'font-weight:bold;color:#435746;':''}white-space:pre-line;overflow-wrap:anywhere;">${emailEscape(line)}</p>`).join('')}</td></tr>`).join('');
    const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
<body style="margin:0;padding:0;background-color:#f7f3ec;color:#20231f;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${title}. Your reply and private amendment link are inside.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f7f3ec;"><tr><td align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#fffdf9;border:1px solid #eee7dc;">
<tr><td align="center" style="padding:32px 24px;background-color:#26372c;color:#fffdf9;"><p style="margin:0 0 10px;font-size:11px;letter-spacing:3px;">WE’RE GETTING MARRIED</p><h1 style="margin:0;font:normal 38px Georgia,serif;">Nick &amp; Belinda</h1><p style="margin:12px 0 0;font-size:13px;">9 June 2027 &nbsp;·&nbsp; Eastington Park</p></td></tr>
<tr><td style="padding:28px 24px;"><h2 style="margin:0 0 14px;font:normal 30px Georgia,serif;color:#26372c;">${title}</h2><p style="margin:0 0 20px;">${intro}</p>
<p style="margin:0;font-size:11px;letter-spacing:2px;color:#555a52;">YOUR REPLY</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${cards}</table>
${song?`<p style="margin:20px 0 0;white-space:pre-line;overflow-wrap:anywhere;"><strong>Song suggestion:</strong> ${emailEscape(song)}</p>`:''}
<h3 style="margin:28px 0 8px;font:normal 24px Georgia,serif;color:#26372c;">Need to make a change?</h3><p style="margin:0 0 20px;">${emailEscape(changeHelp)}</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" bgcolor="#435746" style="border-radius:3px;mso-padding-alt:14px 24px;"><a href="${emailEscape(manageUrl)}" style="display:inline-block;padding:14px 24px;color:#ffffff;text-decoration:none;font-weight:bold;">Amend your RSVP</a></td></tr></table>
<p style="margin:18px 0 0;font-size:13px;color:#555a52;">${linkHelp}</p>
<p style="margin:28px 0 0;">With love,<br><span style="font:normal 26px Georgia,serif;color:#435746;">Nick &amp; Belinda</span></p></td></tr>
<tr><td style="padding:20px 24px;border-top:1px solid #eee7dc;font-size:12px;color:#555a52;">If the button doesn’t work, copy and paste this private link into your browser:<br><a href="${emailEscape(manageUrl)}" style="color:#435746;word-break:break-all;overflow-wrap:anywhere;">${emailEscape(manageUrl)}</a></td></tr>
</table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
    return {subject:amended?'Your updated RSVP for Nick & Belinda':'Your RSVP for Nick & Belinda',text,html};
}
